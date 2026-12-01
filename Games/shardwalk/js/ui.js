/* SHARDWALK - menus, HUD, pause and results. All text uses the bitmap font. */
(function () {
  'use strict';

  var C = Sprites.COLORS;
  var F = Font;
  var UI = {
    titleSel: 0,
    selectSel: 0,
    optionsSel: 0,
    pauseSel: 0,
    resultsSel: 0,
    chestSel: 0,
    chestOpen: 0,
    chestClosing: false,
    resetConfirm: false,
    resetChoice: 0,
    mouseX: -1000,
    mouseY: -1000,
    hits: [],
    notice: '',
    noticeTimer: 0,
    t: 0
  };

  var TITLE_ITEMS = [
    { label: 'CAMPAIGN', action: 'campaign' },
    { label: 'TIME ATTACK', action: 'time' },
    { label: 'OPTIONS', action: 'options' }
  ];
  var PAUSE_ITEMS = ['RESUME', 'RESTART', 'LEVEL SELECT', 'OPTIONS'];
  var CHEST_ITEMS = [
    { id: 'gold', label: 'GOLDEN COURIER', desc: 'GOLD-AMBER ARMOR, VISOR INTACT.', icon: 'courier', toggle: true },
    { id: 'sense', label: 'SHARD SENSE', desc: 'PULSING BEACONS ON UNCOLLECTED SHARDS.', icon: 'sense', toggle: true },
    { id: 'cache', label: 'CACHE KEY', desc: 'OPENS EVERY VAULT AND ALL THREE ABILITIES.', icon: 'key', toggle: false },
    { id: 'infinite', label: 'ENDLESS CHARGES', desc: 'ABILITY CHARGES NEVER RUN OUT.', icon: 'infinite', toggle: true },
    { id: 'close', label: 'CLOSE', desc: 'RETURN TO THE PREVIOUS SCREEN.', icon: 'close', toggle: false }
  ];
  var OPTION_ROWS = [
    { key: 'music', label: 'MUSIC', desc: 'PROCEDURAL VAULT SCORE.' },
    { key: 'sfx', label: 'SFX', desc: 'JUMPS, SHARDS, GATES AND IMPACTS.' },
    { key: 'shake', label: 'SCREEN SHAKE', desc: 'IMPACT KICK ON LANDINGS AND DEATHS.' },
    { key: 'scanlines', label: 'SCANLINES', desc: 'CRT LINES OVER THE WHOLE VAULT.' },
    { key: 'assist', label: 'ASSIST MODE', desc: 'SLOWER WORLD, MIDPOINT CHECKPOINT, NO MEDALS.' },
    { key: 'reset', label: 'RESET PROGRESS', desc: 'ERASES VAULTS, ABILITIES, MEDALS, SHARDS AND TIMES.' },
    { key: 'back', label: 'BACK', desc: 'RETURN.' }
  ];

  /* ------------------------------------------------------------------ util */
  function fill(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function outline(ctx, x, y, w, h, color, t) {
    t = t || 1;
    fill(ctx, x, y, w, t, color);
    fill(ctx, x, y + h - t, w, t, color);
    fill(ctx, x, y, t, h, color);
    fill(ctx, x + w - t, y, t, h, color);
  }

  function panel(ctx, x, y, w, h, accent) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,7,14,0.55)';
    ctx.fillRect(x + 4, y + 5, w, h);
    ctx.fillStyle = 'rgba(11,14,26,0.93)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(21,27,46,0.86)';
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = 'rgba(11,14,26,0.5)';
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
    outline(ctx, x, y, w, h, C.steel, 1);
    var ac = accent || C.cyan;
    fill(ctx, x, y, 10, 1, ac);
    fill(ctx, x, y, 1, 8, ac);
    fill(ctx, x + w - 10, y + h - 1, 10, 1, ac);
    fill(ctx, x + w - 1, y + h - 8, 1, 8, ac);
    ctx.restore();
  }

  function scrim(ctx, alpha) {
    fill(ctx, 0, 0, 480, 270, 'rgba(5,7,14,' + alpha + ')');
  }

  function text(ctx, str, x, y, opts) {
    F.drawText(ctx, str, x, y, opts);
  }

  function center(ctx, str, y, opts) {
    opts = opts || {};
    opts.align = 'center';
    F.drawText(ctx, str, 240, y, opts);
  }

  function clickable(x, y, w, h, fn) {
    UI.hits.push({ x: x, y: y, w: w, h: h, fn: fn });
  }

  function mouseIn(x, y, w, h) {
    return UI.mouseX >= x && UI.mouseX <= x + w && UI.mouseY >= y && UI.mouseY <= y + h;
  }

  function hovered(x, y, w, h) {
    return mouseIn(x, y, w, h);
  }

  function statShards(game) {
    var n = 0;
    var sh = game.save.shards || {};
    for (var id in sh) {
      if (!sh[id]) continue;
      for (var i = 0; i < sh[id].length; i++) if (sh[id][i]) n++;
    }
    return n;
  }

  function totalShards() {
    return window.LEVELS.length * 3;
  }

  function completedCount(game) {
    var n = 0;
    for (var i = 0; i < window.LEVELS.length; i++) {
      if (game.save.completed && game.save.completed[window.LEVELS[i].id]) n++;
    }
    return n;
  }

  function medalFor(medal) {
    return medal === 'gold' || medal === 'silver' || medal === 'bronze';
  }

  function setNotice(txt, sec) {
    UI.notice = txt;
    UI.noticeTimer = sec || 2;
  }

  function drawNotice(ctx) {
    if (UI.noticeTimer <= 0) return;
    var a = Math.min(1, UI.noticeTimer * 2);
    ctx.save();
    ctx.globalAlpha = a;
    var w = Math.max(100, F.measure(UI.notice, { scale: 1 }) + 22);
    fill(ctx, 240 - w / 2, 226, w, 13, 'rgba(11,14,26,0.94)');
    outline(ctx, 240 - w / 2, 226, w, 13, C.steel, 1);
    text(ctx, UI.notice, 240, 230, { align: 'center', color: C.ice, scale: 1 });
    ctx.restore();
  }

  function drawMuteTag(ctx, x, y) {
    if (!AudioSys.isMuted()) return;
    fill(ctx, x, y, 38, 10, 'rgba(11,14,26,0.8)');
    outline(ctx, x, y, 38, 10, C.steel, 1);
    text(ctx, 'MUTED', x + 19, y + 2, { align: 'center', color: C.coral, scale: 1, tracking: 0 });
  }

  /* --------------------------------------------------------------- title */
  UI.prepareTitle = function () {
    UI.titleSel = 0;
  };

  UI.updateTitle = function (game, input) {
    if (input.wasPressed('menuUp') || input.wasPressed('up')) {
      UI.titleSel = (UI.titleSel + TITLE_ITEMS.length - 1) % TITLE_ITEMS.length;
      AudioSys.play('menu');
    } else if (input.wasPressed('menuDown') || input.wasPressed('down')) {
      UI.titleSel = (UI.titleSel + 1) % TITLE_ITEMS.length;
      AudioSys.play('menu');
    }
    if (input.wasPressed('confirm')) {
      AudioSys.play('select');
      activateTitle(game, UI.titleSel);
    }
  };

  function activateTitle(game, index) {
    if (index === 0) game.openSelect('campaign');
    else if (index === 1) game.openSelect('time');
    else game.openOptions('title');
  }

  UI.drawTitle = function (game, ctx) {
    var t = UI.t;
    drawMuteTag(ctx, 434, 10);

    // top label
    center(ctx, 'A PIXEL PARKOUR VAULT', 16, { color: C.mist, tracking: 3, alpha: 0.85, scale: 1 });
    fill(ctx, 200, 28, 80, 1, 'rgba(111,139,176,0.35)');

    Sprites.drawWordmark(ctx, 240, 36, t);
    center(ctx, 'THE RUIN REMEMBERS', 83, { color: C.ice, tracking: 2, alpha: 0.9 });
    fill(ctx, 185, 95, 110, 1, 'rgba(169,198,224,0.25)');

    for (var i = 0; i < TITLE_ITEMS.length; i++) {
      var y = 112 + i * 24;
      var sel = UI.titleSel === i;
      var hov = hovered(150, y - 3, 180, 20);
      if (sel || hov) {
        fill(ctx, 160, y - 3, 160, 20, sel ? 'rgba(255,207,92,0.09)' : 'rgba(78,230,211,0.06)');
        if (sel) {
          fill(ctx, 160, y - 3, 1, 20, C.amber);
          fill(ctx, 319, y - 3, 1, 20, C.amber);
          Sprites.drawDiamond(ctx, 150, y + 5, 4, C.amber, C.white);
          Sprites.drawDiamond(ctx, 330, y + 5, 4, C.amber, C.white);
        }
      }
      text(ctx, TITLE_ITEMS[i].label, 240, y, {
        align: 'center', scale: 2, color: sel ? C.white : (hov ? C.white : C.ice),
        shadow: sel ? C.ink : null, tracking: 2
      });
      clickable(145, y - 4, 190, 22, (function (idx) {
        return function () { UI.titleSel = idx; AudioSys.play('select'); activateTitle(game, idx); };
      })(i));
    }

    center(ctx, 'VAULTS ' + pad2(completedCount(game)) + '/' + window.LEVELS.length +
      '     SHARDS ' + pad2(statShards(game)) + '/' + totalShards(), 193, {
      color: C.steel, tracking: 1
    });
    if (game.save.settings.assist) {
      text(ctx, 'ASSIST ON', 240, 205, { align: 'center', color: C.amber, tracking: 1 });
    }

    fill(ctx, 80, 231, 320, 1, 'rgba(60,82,122,0.35)');
    center(ctx, 'ARROWS MOVE   SPACE JUMP x2   SHIFT DASH   R RESTART', 238, { color: C.mist, tracking: 0, scale: 1 });
    center(ctx, 'ENTER SELECT   ESC BACK   M MUTE   F FULLSCREEN', 252, { color: C.steel, tracking: 0, scale: 1 });

    drawNotice(ctx);
  };

  /* ----------------------------------------------------------- level select */
  UI.prepareSelect = function (game, mode) {
    var first = 0;
    for (var i = 0; i < window.LEVELS.length; i++) {
      if (!game.isLevelCompleted(i) && game.isLevelUnlocked(i)) { first = i; break; }
    }
    UI.selectSel = first;
    game.previewLevel(UI.selectSel);
  };

  /* The select grid is paged: SELECT_COLS x SELECT_ROWS cards per page.
     Everything derives from LEVELS.length, so new vaults only add pages. */
  var SELECT_COLS = 4;
  var SELECT_ROWS = 3;
  var SELECT_PAGE = SELECT_COLS * SELECT_ROWS;

  function pageCount() {
    return Math.max(1, Math.ceil(window.LEVELS.length / SELECT_PAGE));
  }

  function pageOf(index) {
    return Math.floor(index / SELECT_PAGE);
  }

  function pageSize(page) {
    return Math.max(0, Math.min(SELECT_PAGE, window.LEVELS.length - page * SELECT_PAGE));
  }

  function setSelection(game, next) {
    var n = window.LEVELS.length;
    if (next < 0 || next >= n || next === UI.selectSel) return false;
    UI.selectSel = next;
    AudioSys.play('menu');
    game.previewLevel(next);
    return true;
  }

  // Jump to another page, keeping the same grid slot where that page has it.
  function goPage(game, page, slot) {
    var pages = pageCount();
    if (page < 0 || page >= pages) return false;
    var size = pageSize(page);
    if (slot == null) slot = UI.selectSel - pageOf(UI.selectSel) * SELECT_PAGE;
    slot = Math.max(0, Math.min(size - 1, slot));
    return setSelection(game, page * SELECT_PAGE + slot);
  }

  // Arrow navigation inside a page; moving left or right past the page edge
  // turns the page and lands on the same row.
  function moveCard(game, dr, dc) {
    var page = pageOf(UI.selectSel);
    var size = pageSize(page);
    var slot = UI.selectSel - page * SELECT_PAGE;
    var row = Math.floor(slot / SELECT_COLS);
    var col = slot % SELECT_COLS;
    if (dc !== 0) {
      var nc = col + dc;
      var lastCol = Math.min(SELECT_COLS - 1, size - 1 - row * SELECT_COLS);
      if (nc < 0) {
        if (page > 0) goPage(game, page - 1, row * SELECT_COLS + SELECT_COLS - 1);
        return;
      }
      if (nc > lastCol) {
        if (page < pageCount() - 1) {
          var nextSize = pageSize(page + 1);
          var nextRow = Math.min(row, Math.floor((nextSize - 1) / SELECT_COLS));
          goPage(game, page + 1, nextRow * SELECT_COLS);
        }
        return;
      }
      setSelection(game, page * SELECT_PAGE + row * SELECT_COLS + nc);
      return;
    }
    var maxRow = Math.floor((size - 1) / SELECT_COLS);
    row = Math.max(0, Math.min(maxRow, row + dr));
    var maxCol = Math.min(SELECT_COLS - 1, size - 1 - row * SELECT_COLS);
    col = Math.max(0, Math.min(maxCol, col));
    setSelection(game, page * SELECT_PAGE + row * SELECT_COLS + col);
  }

  UI.selectPage = function () { return pageOf(UI.selectSel); };
  UI.selectPages = function () { return pageCount(); };

  UI.updateSelect = function (game, input) {
    if (input.wasPressed('left')) moveCard(game, 0, -1);
    if (input.wasPressed('right')) moveCard(game, 0, 1);
    if (input.wasPressed('menuUp') || input.wasPressed('up')) moveCard(game, -1, 0);
    if (input.wasPressed('menuDown') || input.wasPressed('down')) moveCard(game, 1, 0);
    if (input.wasPressed('back')) { AudioSys.play('back'); game.goTitle(); return; }
    if (input.wasPressed('confirm')) {
      if (!game.isLevelUnlocked(UI.selectSel)) {
        AudioSys.play('denied');
        setNotice('VAULT LOCKED', 1.4);
      } else {
        AudioSys.play('select');
        game.playLevel(UI.selectSel, game.selectMode);
      }
    }
  };

  function drawCardArt(ctx, th, x, y, w, h, selected) {
    fill(ctx, x, y, w, h, th.mid);
    fill(ctx, x, y + 1, w, 2, th.far);
    fill(ctx, x, y + 4, w, 1, th.near);
    // A compact theme skyline: low towers, one taller keep, lit windows.
    for (var i = 0; i < 7; i++) {
      var bx = x + 4 + i * 15;
      var bh = 4 + ((i * 5 + 3) % 6);
      fill(ctx, bx, y + h - bh, 8, bh, th.near);
      fill(ctx, bx + 1, y + h - bh - 1, 6, 1, th.far);
      if (th.window && (i % 2 === 0)) fill(ctx, bx + 3, y + h - bh + 1, 1, 1, th.accent);
    }
    fill(ctx, x + w - 17, y + 3, 3, 3, th.accent);
    fill(ctx, x + 3, y + h - 1, w - 6, 1, selected ? th.accent : 'rgba(11,14,26,0.45)');
  }

  // Header page control: vault range, page dots and clickable page arrows.
  function drawPageIndicator(game, ctx, page, pages, first, last) {
    if (pages <= 1) return;
    var label = 'VAULTS ' + pad2(first + 1) + '-' + pad2(last + 1);
    text(ctx, label, 240, 7, { align: 'center', color: C.ice, tracking: 1, shadow: C.ink });
    var dotGap = 10;
    var dx0 = 240 - (pages - 1) * dotGap / 2;
    for (var p = 0; p < pages; p++) {
      var cx = Math.round(dx0 + p * dotGap);
      var on = p === page;
      var dotHov = hovered(cx - 4, 15, 9, 10);
      Sprites.drawDiamond(ctx, cx, 20, on ? 3 : 2, on ? C.amber : (dotHov ? C.ice : C.steel), on ? C.white : C.mist);
      clickable(cx - 4, 15, 9, 10, (function (target) {
        return function () { goPage(game, target); };
      })(p));
    }
    var arrows = [
      { dir: -1, x: 240 - 62, glyph: '<', show: page > 0 },
      { dir: 1, x: 240 + 62, glyph: '>', show: page < pages - 1 }
    ];
    for (var a = 0; a < arrows.length; a++) {
      var ar = arrows[a];
      if (!ar.show) continue;
      var hov = hovered(ar.x - 9, 3, 18, 24);
      if (hov) fill(ctx, ar.x - 9, 3, 18, 24, 'rgba(78,230,211,0.08)');
      text(ctx, ar.glyph, ar.x, 9, { align: 'center', scale: 2, color: hov ? C.white : C.amber, shadow: C.ink });
      clickable(ar.x - 9, 3, 18, 24, (function (dir) {
        return function () { goPage(game, page + dir); };
      })(ar.dir));
    }
  }

  UI.drawSelect = function (game, ctx) {
    // Opaque header strip: preview art must never wash out the mode labels.
    fill(ctx, 0, 0, 480, 30, 'rgba(7,9,17,0.80)');
    fill(ctx, 0, 30, 480, 1, 'rgba(60,82,122,0.55)');
    drawMuteTag(ctx, 434, 8);
    text(ctx, 'SELECT VAULT', 9, 7, { scale: 2, color: C.white, shadow: C.ink, tracking: 1 });
    var modeLabel = game.selectMode === 'time' ? 'TIME ATTACK' : 'CAMPAIGN';
    text(ctx, modeLabel, 471, 9, { align: 'right', color: game.selectMode === 'time' ? C.coral : C.amber, tracking: 1, shadow: C.ink });
    text(ctx, game.selectMode === 'time' ? 'BEAT THE CLOCK' : 'CLIMB IN ORDER', 471, 19, { align: 'right', color: C.mist, tracking: 0, shadow: C.ink });

    var levels = game.getLevels();
    var cols = SELECT_COLS;
    var page = pageOf(UI.selectSel);
    var pages = pageCount();
    var first = page * SELECT_PAGE;
    var last = first + pageSize(page) - 1;
    drawPageIndicator(game, ctx, page, pages, first, last);
    var cardW = 111, cardH = 62, gap = 4, x0 = 12, y0 = 32;
    for (var i = first; i <= last; i++) {
      var L = window.LEVELS[i];
      var info = levels[i];
      var slot = i - first;
      var col = slot % cols, row = Math.floor(slot / cols);
      var x = x0 + col * (cardW + gap);
      var y = y0 + row * (cardH + gap);
      var th = Sprites.getTheme(L.theme);
      var sel = UI.selectSel === i;
      var hov = hovered(x, y, cardW, cardH);

      // Card plate and art band.
      fill(ctx, x + 3, y + 4, cardW, cardH, 'rgba(5,7,14,0.5)');
      fill(ctx, x, y, cardW, cardH, C.ink);
      fill(ctx, x + 1, y + 1, cardW - 2, cardH - 2, '#141a2b');
      drawCardArt(ctx, th, x + 1, y + 1, cardW - 2, 14, sel);
      outline(ctx, x, y, cardW, cardH, sel ? C.white : (hov ? C.ice : C.steel), 1);
      if (sel) {
        outline(ctx, x + 1, y + 1, cardW - 2, cardH - 2, th.accent, 1);
        fill(ctx, x + 2, y + cardH - 2, cardW - 4, 1, th.accent);
      }

      // Number and theme gem sit on the art strip.
      text(ctx, pad2(i + 1), x + 5, y + 4, { color: info.locked ? C.mist : C.white, shadow: C.ink });
      Sprites.drawDiamond(ctx, x + cardW - 11, y + 7, 3, info.locked ? C.steel : th.accent, info.locked ? C.mist : C.white);

      // Name.
      text(ctx, L.name.toUpperCase(), x + 6, y + 18, {
        color: info.locked ? C.steel : C.white, tracking: 0, shadow: info.locked ? null : C.ink
      });
      fill(ctx, x + 6, y + 28, cardW - 12, 1, 'rgba(60,82,122,0.4)');

      if (info.locked) {
        Sprites.drawLock(ctx, x + cardW / 2 - 3, y + 34, C.mist);
        text(ctx, 'LOCKED', x + cardW / 2, y + 45, { align: 'center', color: C.steel, tracking: 1 });
        text(ctx, 'CLEAR THE LAST', x + cardW / 2, y + 54, { align: 'center', color: C.steel, tracking: 0 });
      } else {
        if (medalFor(info.medal)) {
          Sprites.drawMedal(ctx, x + 15, y + 37, info.medal);
        } else if (info.medal === 'assist') {
          fill(ctx, x + 9, y + 32, 12, 11, 'rgba(154,107,255,0.12)');
          outline(ctx, x + 9, y + 32, 12, 11, C.violet, 1);
          text(ctx, 'A', x + 15, y + 34, { align: 'center', color: C.violet, tracking: 0 });
        } else {
          fill(ctx, x + 9, y + 32, 12, 11, 'rgba(11,14,26,0.5)');
          outline(ctx, x + 9, y + 32, 12, 11, 'rgba(111,139,176,0.35)', 1);
          Sprites.drawDiamond(ctx, x + 15, y + 37, 2, C.steel, C.mist);
        }
        var shards = info.shards || [false, false, false];
        for (var s = 0; s < 3; s++) {
          Sprites.drawShardPip(ctx, x + 28 + s * 9, y + 33, !!shards[s], th.accent);
        }
        var able = info.abilities || [];
        var ax = x + 56;
        for (var ai = 0; ai < able.length; ai++) {
          drawAbilityCardMark(ctx, able[ai].id, ax, y + 31, able[ai].charges, !able[ai].owned);
          ax += 16;
        }
        if (info.unlocks) {
          var ud = abilityDef(info.unlocks);
          text(ctx, 'UNLOCKS ' + (ud ? ud.name : info.unlocks.toUpperCase()), x + 6, y + 45, {
            color: ud ? ud.color : C.amber, tracking: 0
          });
          text(ctx, 'BEST', x + 6, y + 53, { color: C.steel, tracking: 0 });
          text(ctx, info.bestTime != null ? F.formatTime(info.bestTime) : '--:--.--',
            x + cardW - 6, y + 53, { align: 'right', color: info.bestTime != null ? C.ice : C.steel, tracking: 0 });
        } else {
          text(ctx, 'BEST', x + 6, y + 50, { color: C.steel, tracking: 0 });
          text(ctx, info.bestTime != null ? F.formatTime(info.bestTime) : '--:--.--',
            x + cardW - 6, y + 50, { align: 'right', color: info.bestTime != null ? C.ice : C.steel, tracking: 0 });
        }
      }

      clickable(x, y, cardW, cardH, (function (idx) {
        return function () {
          UI.selectSel = idx;
          game.previewLevel(idx);
          if (!game.isLevelUnlocked(idx)) {
            AudioSys.play('denied');
            setNotice('VAULT LOCKED', 1.4);
          } else {
            AudioSys.play('select');
            game.playLevel(idx, game.selectMode);
          }
        };
      })(i));
    }

    fill(ctx, 0, 230, 480, 40, '#070911');
    fill(ctx, 0, 230, 480, 1, 'rgba(60,82,122,0.35)');
    var shards = statShards(game);
    text(ctx, 'SHARDS ' + pad2(shards) + '/' + totalShards(), 9, 235, { color: C.mist, tracking: 0 });
    text(ctx, 'VAULTS ' + pad2(completedCount(game)) + '/' + window.LEVELS.length, 135, 235, { color: C.mist, tracking: 0 });
    text(ctx, 'DEATHS ' + String(game.save.deaths || 0), 261, 235, { color: C.mist, tracking: 0 });
    text(ctx, 'RUNS ' + String(game.save.runs || 0), 393, 235, { color: C.mist, tracking: 0 });
    fill(ctx, 9, 246, 462, 1, 'rgba(60,82,122,0.3)');
    text(ctx, pageCount() > 1 ? 'ARROWS MOVE AND TURN PAGES    ENTER PLAY    ESC BACK' : 'ARROWS MOVE    ENTER PLAY    ESC BACK', 240, 250, { align: 'center', color: C.steel, tracking: 1 });
    text(ctx, 'WEB RIGHT-CLICK    BLINK Q    PULSE V', 240, 259, { align: 'center', color: 'rgba(111,139,176,0.75)', tracking: 0 });
    drawNotice(ctx);
  };

  /* --------------------------------------------------------------- options */
  UI.prepareOptions = function () {
    UI.optionsSel = 0;
    UI.resetConfirm = false;
    UI.resetChoice = 0;
  };

  function optionValue(game, row) {
    var s = game.save.settings;
    if (row === 0) return s.music ? 'ON' : 'OFF';
    if (row === 1) return s.sfx ? 'ON' : 'OFF';
    if (row === 2) return s.shake ? 'ON' : 'OFF';
    if (row === 3) return s.scanlines ? 'ON' : 'OFF';
    if (row === 4) return s.assist ? 'ON' : 'OFF';
    return '';
  }

  function activateOption(game, idx) {
    if (idx === 6) { AudioSys.play('back'); game.closeOptions(); return; }
    if (idx === 5) { AudioSys.play('select'); UI.resetConfirm = true; UI.resetChoice = 0; return; }
    var key = OPTION_ROWS[idx].key;
    game.toggleSetting(key);
    AudioSys.play('select');
  }

  UI.updateOptions = function (game, input) {
    if (UI.resetConfirm) {
      if (input.wasPressed('left') || input.wasPressed('right')) {
        UI.resetChoice = 1 - UI.resetChoice;
        AudioSys.play('menu');
      }
      if (input.wasPressed('back')) {
        UI.resetConfirm = false;
        AudioSys.play('back');
      } else if (input.wasPressed('confirm')) {
        if (UI.resetChoice === 1) {
          AudioSys.play('select');
          game.resetProgress();
          UI.resetConfirm = false;
          setNotice('PROGRESS CLEARED', 2);
        } else {
          AudioSys.play('back');
          UI.resetConfirm = false;
        }
      }
      return;
    }

    if (input.wasPressed('back')) { AudioSys.play('back'); game.closeOptions(); return; }
    if (input.wasPressed('menuUp') || input.wasPressed('up')) {
      UI.optionsSel = (UI.optionsSel + OPTION_ROWS.length - 1) % OPTION_ROWS.length;
      AudioSys.play('menu');
    } else if (input.wasPressed('menuDown') || input.wasPressed('down')) {
      UI.optionsSel = (UI.optionsSel + 1) % OPTION_ROWS.length;
      AudioSys.play('menu');
    }
    if (input.wasPressed('left') || input.wasPressed('right')) {
      if (UI.optionsSel < 5) {
        game.toggleSetting(OPTION_ROWS[UI.optionsSel].key);
        AudioSys.play('menu');
      }
    }
    if (input.wasPressed('confirm')) activateOption(game, UI.optionsSel);
  };

  UI.drawOptions = function (game, ctx) {
    scrim(ctx, 0.45);
    drawMuteTag(ctx, 434, 10);
    center(ctx, 'OPTIONS', 34, { scale: 2, color: C.white, shadow: C.ink, tracking: 2 });
    fill(ctx, 164, 54, 152, 1, 'rgba(78,230,211,0.35)');

    panel(ctx, 64, 66, 352, 148, C.cyan);

    for (var i = 0; i < OPTION_ROWS.length; i++) {
      var y = 78 + i * 18;
      var sel = UI.optionsSel === i;
      var hov = hovered(78, y - 3, 324, 17);
      if (sel || hov) {
        fill(ctx, 78, y - 3, 324, 17, sel ? 'rgba(78,230,211,0.10)' : 'rgba(111,139,176,0.05)');
        if (sel) fill(ctx, 78, y - 3, 2, 17, C.cyan);
      }
      var labelColor = OPTION_ROWS[i].key === 'reset' ? (sel ? C.coral : C.mist) : (sel ? C.white : C.ice);
      text(ctx, OPTION_ROWS[i].label, 90, y, { color: labelColor, tracking: 1 });
      if (OPTION_ROWS[i].key === 'reset') {
        text(ctx, 'ENTER', 390, y, { align: 'right', color: sel ? C.amber : C.steel });
      } else if (OPTION_ROWS[i].key !== 'back') {
        var val = optionValue(game, i);
        text(ctx, val, 390, y, { align: 'right', color: val === 'ON' ? C.cyan : C.mist });
      }
      clickable(78, y - 3, 324, 17, (function (idx) {
        return function () { UI.optionsSel = idx; activateOption(game, idx); };
      })(i));
    }

    var desc = OPTION_ROWS[UI.optionsSel] ? OPTION_ROWS[UI.optionsSel].desc : '';
    text(ctx, desc, 240, 204, { align: 'center', color: C.mist, tracking: 0 });
    text(ctx, 'WEB RIGHT-CLICK    BLINK Q    PULSE V', 240, 226, {
      align: 'center', color: 'rgba(169,198,224,0.72)', tracking: 0
    });
    fill(ctx, 90, 218, 300, 1, 'rgba(60,82,122,0.35)');
    fill(ctx, 0, 237, 480, 23, 'rgba(7,9,17,0.72)');
    text(ctx, 'UP/DOWN SELECT    LEFT/RIGHT CHANGE    ESC BACK', 240, 245, { align: 'center', color: C.steel, tracking: 0 });

    if (UI.resetConfirm) {
      scrim(ctx, 0.68);
      clickable(0, 0, 480, 270, function () {});
      panel(ctx, 120, 92, 240, 106, C.coral);
      text(ctx, 'RESET PROGRESS?', 240, 104, { align: 'center', scale: 2, color: C.white, shadow: C.ink });
      text(ctx, 'ALL VAULTS, MEDALS, SHARDS', 240, 128, { align: 'center', color: C.ice, tracking: 0 });
      text(ctx, 'AND TIMES WILL BE ERASED.', 240, 138, { align: 'center', color: C.ice, tracking: 0 });
      var opts = ['NO', 'YES'];
      for (var j = 0; j < 2; j++) {
        var bx = 158 + j * 92;
        var by = 154;
        var s = UI.resetChoice === j;
        fill(ctx, bx, by, 72, 20, s ? 'rgba(255,107,107,0.18)' : 'rgba(11,14,26,0.6)');
        outline(ctx, bx, by, 72, 20, s ? C.coral : C.steel, 1);
        text(ctx, opts[j], bx + 36, by + 6, { align: 'center', color: s ? C.white : C.mist });
        clickable(bx, by, 72, 20, (function (idx) {
          return function () {
            UI.resetChoice = idx;
            AudioSys.play(idx === 1 ? 'select' : 'back');
            if (idx === 1) {
              game.resetProgress();
              UI.resetConfirm = false;
              setNotice('PROGRESS CLEARED', 2);
            } else UI.resetConfirm = false;
          };
        })(j));
      }
    }
  };

  /* ------------------------------------------------------------- chest menu */
  UI.prepareChest = function () {
    UI.chestSel = 0;
    UI.chestOpen = 0;
    UI.chestClosing = false;
    // Drop the select/title click targets from the last frame at once, so a
    // click before the first chest frame cannot reach the backdrop.
    UI.hits = [];
    clickable(0, 0, 480, 270, function () {});
  };

  UI.chestItems = function (game) {
    var s = game.save.secrets || {};
    var out = [];
    for (var i = 0; i < CHEST_ITEMS.length; i++) {
      var item = CHEST_ITEMS[i];
      var value = '';
      if (item.id === 'gold' || item.id === 'sense' || item.id === 'infinite') {
        value = s[item.id] ? 'ON' : 'OFF';
      } else if (item.id === 'cache') {
        value = game.cacheApplied() ? 'APPLIED' : 'READY';
      }
      out.push({
        id: item.id,
        label: item.label,
        description: item.desc,
        value: value,
        toggle: !!item.toggle
      });
    }
    return out;
  };

  function activateChestItem(game, index) {
    var item = CHEST_ITEMS[index];
    if (!item) return;
    if (item.id === 'close') {
      game.closeChest();
      return;
    }
    if (item.id === 'cache') {
      if (game.cacheApplied()) {
        AudioSys.play('menu');
      } else {
        game.applyCacheKey();
      }
      return;
    }
    game.toggleSecret(item.id);
    AudioSys.play('select');
  }

  UI.updateChest = function (game, input, dt) {
    if (UI.chestClosing) {
      UI.chestOpen = Math.max(0, UI.chestOpen - dt / 0.34);
      if (UI.chestOpen <= 0) game.finishChestClose();
      return;
    }
    UI.chestOpen = Math.min(1, UI.chestOpen + dt / 0.5);

    if (input.wasPressed('back')) {
      game.closeChest();
      return;
    }
    if (input.wasPressed('menuUp') || input.wasPressed('up')) {
      UI.chestSel = (UI.chestSel + CHEST_ITEMS.length - 1) % CHEST_ITEMS.length;
      AudioSys.play('menu');
    } else if (input.wasPressed('menuDown') || input.wasPressed('down')) {
      UI.chestSel = (UI.chestSel + 1) % CHEST_ITEMS.length;
      AudioSys.play('menu');
    }
    if (input.wasPressed('left') || input.wasPressed('right')) {
      if (CHEST_ITEMS[UI.chestSel] && CHEST_ITEMS[UI.chestSel].toggle) {
        activateChestItem(game, UI.chestSel);
      }
    }
    if (input.wasPressed('confirm')) activateChestItem(game, UI.chestSel);
  };

  UI.drawChest = function (game, ctx) {
    // The paused menu underneath must not keep its click targets active.
    UI.hits = [];
    // Full-screen catcher registered first: hit tests run last-registered
    // first, so chest rows still win and every other click is swallowed.
    clickable(0, 0, 480, 270, function () {});
    scrim(ctx, 0.78);
    panel(ctx, 48, 8, 384, 254, C.amber);

    Sprites.drawChest(ctx, 240, 126, UI.chestOpen, UI.t);
    center(ctx, 'SECRET CACHE', 18, { scale: 2, color: C.amber, shadow: C.ink, tracking: 2 });
    center(ctx, 'THE VAULT KEEPS A PRIVATE STASH', 38, { color: C.ice, tracking: 1 });
    fill(ctx, 180, 48, 120, 1, 'rgba(255,207,92,0.28)');

    var rows = UI.chestItems(game);
    for (var i = 0; i < CHEST_ITEMS.length; i++) {
      var item = CHEST_ITEMS[i];
      var row = rows[i];
      var y = 140 + i * 21;
      var sel = UI.chestSel === i;
      var hov = hovered(66, y - 1, 348, 20);
      if (sel || hov) {
        fill(ctx, 66, y - 1, 348, 20, sel ? 'rgba(255,207,92,0.11)' : 'rgba(169,198,224,0.05)');
        if (sel) fill(ctx, 66, y - 1, 2, 20, C.amber);
      }
      if (sel) Sprites.drawDiamond(ctx, 72, y + 6, 3, C.amber, C.white);
      var iconColor = item.id === 'close' ? (sel ? C.coral : C.mist) : (sel ? C.amber : C.ice);
      Sprites.drawChestIcon(ctx, item.icon, 82, y + 3, iconColor);
      text(ctx, item.label, 96, y + 2, { color: sel ? C.white : C.ice, tracking: 1 });
      text(ctx, item.desc, 96, y + 10, { color: sel ? C.mist : 'rgba(111,139,176,0.82)', tracking: 0 });
      if (row.value) {
        var valueColor = row.value === 'ON' || row.value === 'APPLIED' ? C.amber : (row.value === 'READY' ? C.cyan : C.steel);
        text(ctx, row.value, 408, y + 2, { align: 'right', color: valueColor, tracking: 0 });
      }
      if (!UI.chestClosing) {
        clickable(66, y - 1, 348, 20, (function (idx) {
          return function () {
            UI.chestSel = idx;
            activateChestItem(game, idx);
          };
        })(i));
      }
    }

    fill(ctx, 76, 247, 328, 1, 'rgba(60,82,122,0.35)');
    center(ctx, 'UP/DOWN SELECT   LEFT/RIGHT TOGGLE   ENTER USE   ESC CLOSE', 252, {
      color: C.steel, tracking: 0
    });
  };

  /* ----------------------------------------------------------------- pause */
  UI.preparePause = function () {
    UI.pauseSel = 0;
  };

  UI.updatePause = function (game, input) {
    if (input.wasPressed('menuUp') || input.wasPressed('up')) {
      UI.pauseSel = (UI.pauseSel + PAUSE_ITEMS.length - 1) % PAUSE_ITEMS.length;
      AudioSys.play('menu');
    } else if (input.wasPressed('menuDown') || input.wasPressed('down')) {
      UI.pauseSel = (UI.pauseSel + 1) % PAUSE_ITEMS.length;
      AudioSys.play('menu');
    }
    if (input.wasPressed('confirm')) activatePause(game, UI.pauseSel);
  };

  function activatePause(game, idx) {
    AudioSys.play('select');
    if (idx === 0) game.resume();
    else if (idx === 1) game.restartLevel();
    else if (idx === 2) game.abortToSelect();
    else if (idx === 3) game.openOptions('pause');
  }

  UI.drawPause = function (game, ctx) {
    scrim(ctx, 0.55);
    panel(ctx, 112, 32, 256, 202, C.amber);
    center(ctx, 'PAUSED', 47, { scale: 2, color: C.white, shadow: C.ink, tracking: 2 });
    fill(ctx, 168, 66, 144, 1, 'rgba(255,207,92,0.3)');
    var L = window.LEVELS[game.levelIndex];
    center(ctx, pad2(game.levelIndex + 1) + '  ' + L.name.toUpperCase(), 74, { color: C.ice, tracking: 1 });
    center(ctx, F.formatTime(game.time), 86, { color: C.amber, tracking: 1 });

    for (var i = 0; i < PAUSE_ITEMS.length; i++) {
      var y = 106 + i * 20;
      var sel = UI.pauseSel === i;
      var hov = hovered(148, y - 3, 184, 18);
      if (sel || hov) {
        fill(ctx, 148, y - 3, 184, 18, sel ? 'rgba(255,207,92,0.11)' : 'rgba(111,139,176,0.05)');
        if (sel) fill(ctx, 148, y - 3, 2, 18, C.amber);
      }
      text(ctx, PAUSE_ITEMS[i], 240, y + 1, {
        align: 'center', color: sel ? C.white : (hov ? C.ice : C.mist), shadow: sel ? C.ink : null
      });
      clickable(148, y - 3, 184, 18, (function (idx) {
        return function () { UI.pauseSel = idx; activatePause(game, idx); };
      })(i));
    }

    if (game.save.settings.assist) text(ctx, 'ASSIST', 240, 180, { align: 'center', color: C.amber, tracking: 0 });
    else text(ctx, 'THE CLOCK IS STOPPED', 240, 180, { align: 'center', color: C.steel, tracking: 0 });
    fill(ctx, 136, 190, 208, 1, 'rgba(60,82,122,0.35)');
    center(ctx, 'WEB RIGHT-CLICK   BLINK Q   PULSE V', 196, { color: C.ice, tracking: 0 });
    center(ctx, 'A D MOVE   SPACE JUMP x2   SHIFT DASH', 209, { color: C.mist, tracking: 0 });
    center(ctx, 'R RESTART   ESC RESUME', 221, { color: C.steel, tracking: 0 });
  };

  /* --------------------------------------------------------------- results */
  UI.prepareResults = function (game) {
    UI.resultsSel = game.results && game.results.nextIndex == null ? 2 : 0;
  };

  UI.updateResults = function (game, input) {
    if (input.wasPressed('left') || input.wasPressed('right')) {
      UI.resultsSel = (UI.resultsSel + 3 + (input.wasPressed('left') ? -1 : 1)) % 3;
      AudioSys.play('menu');
    }
    if (input.wasPressed('back')) { AudioSys.play('back'); game.resultsLevels(); return; }
    if (input.wasPressed('confirm')) {
      AudioSys.play('select');
      if (UI.resultsSel === 0) game.resultsNext();
      else if (UI.resultsSel === 1) game.resultsRetry();
      else game.resultsLevels();
    }
  };

  UI.drawResults = function (game, ctx) {
    var res = game.results;
    if (!res) return;
    scrim(ctx, 0.62);
    // confetti-like shard motes in the scrim (drawn from the game's frozen state)
    panel(ctx, 56, 24, 368, 210, res.medal === 'gold' ? C.amber : C.cyan);
    text(ctx, 'VAULT REPORT', 240, 34, { align: 'center', color: C.steel, tracking: 2 });
    text(ctx, 'VAULT CLEARED', 240, 45, { align: 'center', scale: 2, color: C.white, shadow: C.ink, tracking: 2 });
    text(ctx, pad2(game.levelIndex + 1) + '  ' + res.levelName.toUpperCase(), 240, 68, { align: 'center', color: C.ice, tracking: 1 });
    fill(ctx, 184, 80, 112, 1, 'rgba(78,230,211,0.28)');

    text(ctx, 'TIME', 240, 88, { align: 'center', color: C.steel, tracking: 2 });
    text(ctx, F.formatTime(res.time), 240, 97, { align: 'center', scale: 2, color: C.amber, shadow: C.ink, tracking: 1 });
    text(ctx, 'BEST  ' + F.formatTime(res.best), 240, 117, { align: 'center', color: C.ice, tracking: 0 });
    if (res.newBest) {
      text(ctx, 'NEW BEST', 240, 127, { align: 'center', color: C.amber, tracking: 1 });
    }

    // shard pips
    var pipsX = 198;
    for (var i = 0; i < 3; i++) {
      Sprites.drawShardPip(ctx, pipsX + i * 13, 134, i < res.shards, C.cyan);
    }
    text(ctx, res.shards + ' / 3', 260, 135, { color: C.ice, tracking: 0 });

    // First clear ability unlock.
    if (res.abilityUnlocked) {
      drawAbilityUnlock(ctx, 240, 150, res.abilityUnlocked);
    }

    // medal
    var medalY = res.abilityUnlocked ? 169 : 160;
    if (res.assist) {
      drawTag(ctx, 240, medalY, 'ASSIST - NO MEDAL', C.violet);
    } else if (res.medal) {
      Sprites.drawMedal(ctx, 207, medalY, res.medal);
      text(ctx, res.medal.toUpperCase(), 222, medalY - 4, { color: res.medal === 'gold' ? C.amber : res.medal === 'silver' ? C.ice : '#d69a72', tracking: 1 });
    } else {
      drawTag(ctx, 240, medalY, 'NO MEDAL', C.steel);
    }

    var labels = ['NEXT', 'RETRY', 'LEVELS'];
    var bw = 88, gap = 8, total = bw * 3 + gap * 2;
    for (var b = 0; b < 3; b++) {
      var x = 240 - total / 2 + b * (bw + gap);
      var y = res.abilityUnlocked ? 183 : 178;
      var sel = UI.resultsSel === b;
      var hov = hovered(x, y, bw, 22);
      var disabled = b === 0 && res.nextIndex == null;
      fill(ctx, x, y, bw, 22, sel ? 'rgba(78,230,211,0.12)' : 'rgba(11,14,26,0.45)');
      if (sel) outline(ctx, x, y, bw, 22, C.cyan, 1);
      else outline(ctx, x, y, bw, 22, hov ? C.ice : C.steel, 1);
      text(ctx, labels[b], x + bw / 2, y + 7, {
        align: 'center', color: disabled ? C.steel : (sel ? C.white : C.mist), tracking: 1
      });
      clickable(x, y, bw, 22, (function (idx) {
        return function () {
          UI.resultsSel = idx;
          AudioSys.play('select');
          if (idx === 0) game.resultsNext();
          else if (idx === 1) game.resultsRetry();
          else game.resultsLevels();
        };
      })(b));
    }

    // footer inside panel
    center(ctx, res.mode === 'time' ? 'TIME ATTACK' : 'CAMPAIGN', 207, { color: res.mode === 'time' ? C.coral : C.amber, tracking: 1 });
    fill(ctx, 84, 216, 312, 1, 'rgba(60,82,122,0.3)');
    text(ctx, 'ENTER SELECT    LEFT/RIGHT CHOOSE    ESC LEVELS', 240, 247, { align: 'center', color: C.steel, tracking: 0 });
    drawNotice(ctx);
  };

  function drawTag(ctx, cx, cy, label, color) {
    var w = F.measure(label, { scale: 1 }) + 14;
    fill(ctx, cx - w / 2, cy - 5, w, 13, 'rgba(11,14,26,0.7)');
    outline(ctx, cx - w / 2, cy - 5, w, 13, color, 1);
    text(ctx, label, cx, cy - 1, { align: 'center', color: color, tracking: 0 });
  }

  function abilityDef(id) {
    return window.Abilities && window.Abilities.DEFS ? window.Abilities.DEFS[id] : null;
  }

  function abilityColor(id) {
    var d = abilityDef(id);
    return d ? d.color : C.cyan;
  }

  function abilityLabel(id, chargeText) {
    var d = abilityDef(id);
    return (d ? d.name : id.toUpperCase()) + (chargeText == null ? '' : ' ' + chargeText);
  }

  function drawAbilityCardMark(ctx, id, x, y, charge, dim) {
    var d = abilityDef(id);
    if (!d) return 0;
    var col = dim ? C.steel : d.color;
    Sprites.drawAbilityIcon(ctx, x, y, id, col);
    text(ctx, String(charge == null ? d.charges : charge), x + 11, y + 1, {
      color: dim ? C.steel : C.white, tracking: 0
    });
    return 17;
  }

  function drawAbilityUnlock(ctx, cx, cy, id) {
    var d = abilityDef(id);
    if (!d) return;
    var label = 'ABILITY UNLOCKED  ' + d.name;
    var w = F.measure(label, { scale: 1 }) + 32;
    fill(ctx, cx - w / 2, cy - 8, w, 17, 'rgba(11,14,26,0.86)');
    outline(ctx, cx - w / 2, cy - 8, w, 17, d.color, 1);
    Sprites.drawAbilityIcon(ctx, cx - w / 2 + 7, cy - 4, id, d.color);
    text(ctx, label, cx - w / 2 + 20, cy - 4, { color: d.color, tracking: 0 });
  }

  /* -------------------------------------------------------------------- HUD */
  UI.drawAbilityHUD = function (game, ctx) {
    var list = game.abilities.available;
    if (!list.length) return;
    var tokens = [];
    var total = 10;
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      var label = abilityLabel(id, game.abilities.chargeText(id));
      var w = 9 + 4 + F.measure(label, { tracking: 0 }) + 8;
      tokens.push({ id: id, label: label, w: w });
      total += w;
    }
    var x = 240 - total / 2;
    var y = 25;
    fill(ctx, x, y, total, 12, 'rgba(11,14,26,0.88)');
    outline(ctx, x, y, total, 12, 'rgba(60,82,122,0.85)', 1);
    for (var t = 0; t < tokens.length; t++) {
      var tok = tokens[t];
      var d = abilityDef(tok.id);
      var charges = game.abilities.charges[tok.id];
      var flash = game.abilities.flash[tok.id] || 0;
      var empty = game.abilities.empty[tok.id] || 0;
      if (flash > 0) {
        fill(ctx, x + 1, y + 1, tok.w - 1, 10, Sprites.hexToRgba(d.color, Math.min(0.30, flash * 0.8)));
      }
      if (empty > 0 && Math.floor(empty * 18) % 2 === 0) {
        outline(ctx, x, y, tok.w, 12, C.coral, 1);
      }
      Sprites.drawAbilityIcon(ctx, x + 5, y + 2, tok.id, d.color);
      var infinite = !!(game.save.secrets && game.save.secrets.infinite);
      var col = (!infinite && charges <= 0) ? C.coral : (flash > 0 ? C.white : C.ice);
      text(ctx, tok.label, x + 17, y + 3, { color: col, tracking: 0 });
      x += tok.w;
      if (t < tokens.length - 1) fill(ctx, x - 4, y + 3, 1, 6, 'rgba(60,82,122,0.6)');
    }
  };

  UI.drawAbilityBanner = function (game, ctx) {
    var ab = game.abilities;
    if (!ab || ab.bannerTimer <= 0) return;
    var L = window.LEVELS[game.levelIndex];
    var list = ab.available;
    if (!list.length && !L.unlocks) return;
    var rows = list.length;
    var h = 15 + (rows || 1) * 12;
    var w = 230;
    var x = 240 - w / 2;
    var y = game.mode === 'time' ? 51 : 39;
    var fade = ab.bannerTimer > 0.8 ? 1 : Math.max(0, ab.bannerTimer / 0.8);
    ctx.save();
    ctx.globalAlpha = fade;
    fill(ctx, x + 2, y + 3, w, h, 'rgba(5,7,14,0.4)');
    fill(ctx, x, y, w, h, 'rgba(11,14,26,0.88)');
    outline(ctx, x, y, w, h, 'rgba(60,82,122,0.9)', 1);
    fill(ctx, x, y, 2, h, C.cyan);
    if (!list.length) {
      var rd = abilityDef(L.unlocks);
      text(ctx, 'VAULT REWARD', x + 9, y + 5, { color: C.steel, tracking: 1 });
      Sprites.drawAbilityIcon(ctx, x + 9, y + 16, L.unlocks, rd.color);
      text(ctx, 'CLEAR TO UNLOCK  ' + rd.name, x + 23, y + 18, { color: rd.color, tracking: 0 });
    } else {
      text(ctx, 'ABILITIES READY', x + 9, y + 5, { color: C.steel, tracking: 1 });
      for (var i = 0; i < list.length; i++) {
        var id = list[i];
        var d = abilityDef(id);
        var ry = y + 15 + i * 12;
        Sprites.drawAbilityIcon(ctx, x + 9, ry, id, d.color);
        text(ctx, d.name + '  ' + ab.chargeText(id), x + 23, ry + 1, { color: C.white, tracking: 0 });
        text(ctx, d.control, x + w - 9, ry + 1, { align: 'right', color: d.color, tracking: 0 });
      }
    }
    ctx.restore();
  };

  UI.drawHUD = function (game, ctx) {
    var world = game.world;
    if (!world) return;
    var L = window.LEVELS[game.levelIndex];
    var th = Sprites.getTheme(L.theme);
    var shards = world.shardCount();

    fill(ctx, 0, 0, 480, 22, 'rgba(11,14,26,0.82)');
    fill(ctx, 0, 21, 480, 1, 'rgba(60,82,122,0.55)');
    fill(ctx, 0, 22, 480, 1, 'rgba(0,0,0,0.18)');

    text(ctx, pad2(game.levelIndex + 1), 8, 7, { color: th.accent, tracking: 1 });
    text(ctx, L.name.toUpperCase(), 23, 7, { color: C.white, tracking: 0 });
    fill(ctx, 8, 17, Math.max(30, F.measure(L.name) + 15), 1, 'rgba(60,82,122,0.32)');

    text(ctx, F.formatTime(game.time), 240, 7, { align: 'center', color: C.ice, tracking: 1 });
    var abilityY = game.abilities.available.length ? 38 : 25;
    if (game.mode === 'time') {
      text(ctx, 'TIME ATTACK', 240, abilityY, { align: 'center', color: C.coral, tracking: 1 });
    }

    for (var i = 0; i < 3; i++) {
      Sprites.drawShardPip(ctx, 424 + i * 9, 6, i < shards, C.cyan);
    }
    text(ctx, shards + '/3', 472, 8, { align: 'right', color: C.ice, tracking: 0 });

    if (world.keysTotal > 0) {
      var keyLabel = 'KEYS ' + world.keys + '/' + world.keysTotal;
      var keyColor = world.keys > 0 ? C.amber : C.steel;
      var keyW = F.measure(keyLabel, { tracking: 0 });
      var keyX = 412 - keyW;
      // small key icon, inside the 22px bar, left of the shard pips
      fill(ctx, keyX - 8, 10, 3, 3, keyColor);
      fill(ctx, keyX - 5, 11, 4, 1, keyColor);
      fill(ctx, keyX - 1, 11, 1, 3, keyColor);
      text(ctx, keyLabel, keyX, 7, { color: world.keys > 0 ? C.amber : C.mist, tracking: 0 });
    }

    var deathLabel = 'DEATHS ' + pad2(game.deaths);
    var deathW = F.measure(deathLabel, { tracking: 0 });
    fill(ctx, 472 - deathW - 6, 23, deathW + 8, 12, 'rgba(11,14,26,0.55)');
    text(ctx, deathLabel, 472, 27, { align: 'right', color: game.deaths > 0 ? C.coral : C.steel, tracking: 0 });

    if (game.save.settings.assist) {
      fill(ctx, 8, 27, 50, 11, 'rgba(11,14,26,0.86)');
      outline(ctx, 8, 27, 50, 11, C.amber, 1);
      text(ctx, 'ASSIST', 33, 29, { align: 'center', color: C.amber, tracking: 0 });
      document.body.dataset.assist = '1';
    } else {
      document.body.dataset.assist = '0';
    }

    UI.drawAbilityHUD(game, ctx);

    // Level hint fades after a few seconds, and is suppressed in time attack.
    if (game.mode !== 'time' && game.time < 7.5 && !game.dying) {
      var fade = game.time > 5.5 ? Math.max(0, 1 - (game.time - 5.5) / 2) : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      var hint = L.hint;
      var hw = F.measure(hint, { scale: 1 });
      var x = 12;
      fill(ctx, x - 3, 248, Math.min(456, hw + 10), 14, 'rgba(11,14,26,0.72)');
      fill(ctx, x - 3, 248, 2, 14, th.accent);
      text(ctx, hint, x + 2, 252, { color: C.ice, tracking: 0 });
      ctx.restore();
    }

    UI.drawAbilityBanner(game, ctx);

    if (game.save.settings.assist) drawMuteTag(ctx, 372, 27);
    else if (AudioSys.isMuted()) drawMuteTag(ctx, 372, 27);
  };

  /* -------------------------------------------------------------- utility API */
  UI.beginFrame = function () {
    UI.hits = [];
  };

  UI.handleClick = function (game, x, y) {
    for (var i = UI.hits.length - 1; i >= 0; i--) {
      var h = UI.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        h.fn();
        return true;
      }
    }
    return false;
  };

  UI.updateClock = function (dt) {
    UI.t += dt;
    if (UI.noticeTimer > 0) UI.noticeTimer = Math.max(0, UI.noticeTimer - dt);
  };

  UI.setNotice = setNotice;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  window.UI = UI;
})();
