/* SHARDWALK - procedural pixel art: courier frames, tiles, props, wordmark. */
(function () {
  'use strict';

  var COLORS = {
    ink: '#0b0e1a',
    deep: '#151b2e',
    blue: '#223052',
    steel: '#3c527a',
    mist: '#6f8bb0',
    ice: '#a9c6e0',
    white: '#eaf3ff',
    cyan: '#4ee6d3',
    azure: '#2f8cff',
    amber: '#ffcf5c',
    coral: '#ff6b6b',
    violet: '#9a6bff',
    lime: '#9be564',
    gateA: '#4ee6d3',
    gateB: '#9a6bff'
  };

  var THEMES = {
    title: {
      sky: ['#080b18', '#101329', '#1d1838', '#3a2340', '#6e3948', '#b86451'],
      star: '#a9c6e0', starAmount: 0.55,
      moon: { core: '#ffcf5c', halo: '#b06a4e', x: 432, y: 43, r: 16 },
      far: '#221a33', mid: '#171226', near: '#0d0a16',
      rim: '#c07a56', window: '#ffcf5c', fog: '#6a4050',
      accent: '#ffcf5c', accent2: '#4ee6d3',
      tile: { base: '#3b3546', dark: '#211d2c', light: '#5c5365', edge: '#b98a5f', moss: '#8a8a4a', crack: '#2a2434', seam: '#332d3e' },
      torch: { outer: '#ff6b6b', mid: '#ffcf5c', core: '#eaf3ff', glow: 'rgba(255,179,92,0.20)' },
      ambient: 'ash', dust: '#d9945a'
    },
    ruins: {
      sky: ['#121326', '#1b1730', '#2d2038', '#4a2b3d', '#8a4a44', '#c97852'],
      star: '#a9c6e0', starAmount: 0.35,
      moon: { core: '#ffcf5c', halo: '#a85a48', x: 352, y: 44, r: 20 },
      far: '#241d33', mid: '#1a1627', near: '#100e1b',
      rim: '#b06a4e', window: '#ffcf5c', fog: '#7a4a52',
      accent: '#ffcf5c', accent2: '#4ee6d3',
      tile: { base: '#3b3546', dark: '#211d2c', light: '#5c5365', edge: '#b98a5f', moss: '#8a8a4a', crack: '#2a2434', seam: '#332d3e' },
      torch: { outer: '#ff6b6b', mid: '#ffcf5c', core: '#eaf3ff', glow: 'rgba(255,179,92,0.20)' },
      ambient: 'ash', dust: '#d9945a'
    },
    walls: {
      sky: ['#080b16', '#0d1424', '#151b2e', '#1d2b47', '#2a3e5f', '#3c527a'],
      star: '#a9c6e0', starAmount: 0.7,
      moon: { core: '#eaf3ff', halo: '#6f8bb0', x: 386, y: 40, r: 18 },
      far: '#171d31', mid: '#101526', near: '#090c16',
      rim: '#6f8bb0', window: '#4ee6d3', fog: '#223052',
      accent: '#a9c6e0', accent2: '#4ee6d3',
      tile: { base: '#2b3a52', dark: '#172236', light: '#486588', edge: '#6f8bb0', moss: '#4ee6d3', crack: '#1b2940', seam: '#22314a' },
      torch: { outer: '#4ee6d3', mid: '#a9c6e0', core: '#eaf3ff', glow: 'rgba(78,230,211,0.16)' },
      ambient: 'snow', dust: '#a9c6e0'
    },
    sky: {
      sky: ['#1b1630', '#32203e', '#5a2f4a', '#8f4750', '#c96a56', '#ff9a6b'],
      star: '#ffcf5c', starAmount: 0.2,
      moon: { core: '#ffcf5c', halo: '#ff6b6b', x: 312, y: 84, r: 25 },
      far: '#3a2740', mid: '#291b33', near: '#181222',
      rim: '#ffcf5c', window: '#ffcf5c', fog: '#8f5a5a',
      accent: '#ff6b6b', accent2: '#ffcf5c',
      tile: { base: '#4a3a48', dark: '#2a2030', light: '#705769', edge: '#d0805a', moss: '#b87a4a', crack: '#302436', seam: '#3c2f40' },
      torch: { outer: '#ff6b6b', mid: '#ffcf5c', core: '#eaf3ff', glow: 'rgba(255,140,96,0.18)' },
      ambient: 'petal', dust: '#ff9a7a'
    },
    locks: {
      sky: ['#0e0a1a', '#150f28', '#221540', '#341e58', '#4a2a70'],
      star: '#9a6bff', starAmount: 0.45,
      moon: { core: '#a9c6e0', halo: '#9a6bff', x: 118, y: 46, r: 17 },
      far: '#211837', mid: '#181026', near: '#0c0914',
      rim: '#9a6bff', window: '#4ee6d3', fog: '#3a2456',
      accent: '#9a6bff', accent2: '#4ee6d3',
      tile: { base: '#392a50', dark: '#1e1533', light: '#594070', edge: '#9a6bff', moss: '#6f4a9a', crack: '#221836', seam: '#302344' },
      torch: { outer: '#9a6bff', mid: '#eaf3ff', core: '#ffffff', glow: 'rgba(154,107,255,0.18)' },
      ambient: 'spark', dust: '#9a6bff'
    },
    cave: {
      sky: ['#071014', '#0a191c', '#102a2c', '#163a36', '#1f4a3e'],
      star: null, starAmount: 0,
      moon: null,
      far: '#0e2224', mid: '#08171a', near: '#040c0e',
      rim: '#4e7a68', window: '#ffcf5c', fog: '#163a36',
      accent: '#4ee6d3', accent2: '#ffcf5c',
      tile: { base: '#263a38', dark: '#13201f', light: '#3d5a52', edge: '#4e7a68', moss: '#4ee6d3', crack: '#162523', seam: '#213230' },
      torch: { outer: '#ff6b6b', mid: '#ffcf5c', core: '#eaf3ff', glow: 'rgba(255,179,92,0.18)' },
      ambient: 'spore', dust: '#4ee6d3'
    },
    depths: {
      sky: ['#080c16', '#0d1730', '#132448', '#1a3560', '#254a78'],
      star: '#a9c6e0', starAmount: 0.35,
      moon: { core: '#eaf3ff', halo: '#3c527a', x: 406, y: 54, r: 15 },
      far: '#162a44', mid: '#0e1c30', near: '#070d18',
      rim: '#6f8bb0', window: '#a9c6e0', fog: '#1d3c66',
      accent: '#a9c6e0', accent2: '#4ee6d3',
      tile: { base: '#2c4056', dark: '#172431', light: '#4a6884', edge: '#a9c6e0', moss: '#4ee6d3', crack: '#1d2d3c', seam: '#26394c' },
      torch: { outer: '#4ee6d3', mid: '#a9c6e0', core: '#eaf3ff', glow: 'rgba(120,190,220,0.16)' },
      ambient: 'bubble', dust: '#a9c6e0'
    },
    keystone: {
      sky: ['#191223', '#241a26', '#3d2828', '#613a26', '#8f5528', '#c98a3e'],
      star: '#ffcf5c', starAmount: 0.18,
      moon: { core: '#ffcf5c', halo: '#8f5528', x: 344, y: 38, r: 22 },
      far: '#301f29', mid: '#241820', near: '#140d15',
      rim: '#ffcf5c', window: '#ffcf5c', fog: '#6a3e2e',
      accent: '#ffcf5c', accent2: '#ff6b6b',
      tile: { base: '#4a3a30', dark: '#2a1f1b', light: '#6e5642', edge: '#d9a04e', moss: '#8a7a3a', crack: '#33251e', seam: '#3e3026' },
      torch: { outer: '#ff6b6b', mid: '#ffcf5c', core: '#eaf3ff', glow: 'rgba(255,179,92,0.20)' },
      ambient: 'ember', dust: '#ffcf5c'
    },
    finale: {
      sky: ['#080c18', '#0d1830', '#142948', '#1c4560', '#2e7580', '#7ad0c8'],
      star: '#eaf3ff', starAmount: 0.65,
      moon: { core: '#eaf3ff', halo: '#4ee6d3', x: 390, y: 46, r: 23 },
      far: '#1a3344', mid: '#122532', near: '#0a151d',
      rim: '#4ee6d3', window: '#eaf3ff', fog: '#2e7580',
      accent: '#4ee6d3', accent2: '#eaf3ff',
      tile: { base: '#3a5260', dark: '#1d2f38', light: '#5f7e88', edge: '#a9e8e0', moss: '#4ee6d3', crack: '#22343c', seam: '#2e4650' },
      torch: { outer: '#4ee6d3', mid: '#a9e8e0', core: '#ffffff', glow: 'rgba(78,230,211,0.22)' },
      ambient: 'spark', dust: '#4ee6d3'
    }
  };

  function getTheme(id) { return THEMES[id] || THEMES.ruins; }

  function hash(x, y, seed) {
    var h = (x | 0) * 374761393 + (y | 0) * 668265263 + (seed | 0) * 69069;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return { canvas: c, ctx: g };
  }

  function fill(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x | 0, y | 0, w | 0, h | 0);
  }

  /* ---------------------------------------------------------------------
     Player art. 12x16 matrices; hitbox is 8x13 and sprite is anchored so
     the feet sit on the hitbox bottom. */
  var PLAYER_ROWS = {
    idle0: [
      '.......a....',
      '.......o....',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '..oaaaaaao..',
      'a..obbbbo...',
      'aa.oobbbboo.',
      '..oobbbboo..',
      '...obbbbo...',
      '...oo.oo....',
      '...ob.bo....',
      '..ooo.ooo...'
    ],
    idle1: [
      '........a...',
      '........o...',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '..oaaaaaao..',
      '.a.obbbbo...',
      'aa.oobbbboo.',
      '..oobbbboo..',
      '...obbbbo...',
      '...oo.oo....',
      '...ob.bo....',
      '..ooo.ooo...'
    ],
    run0: [
      '.......a....',
      '.......o....',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '.aoaaaaaao..',
      'a..obbbbo...',
      'aa.oobbbboo.',
      '..oobbbboo..',
      '...obbbbo...',
      '..oo..oo....',
      '..ob...bo...',
      '.ooo...ooo..'
    ],
    run1: [
      '.......a....',
      '.......o....',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '..oaaaaaao..',
      'a..obbbbo...',
      'aa.oobbbboo.',
      '..oobbbboo..',
      '...obbbbo...',
      '...oo.oo....',
      '...ob.bo....',
      '..ooo.ooo...'
    ],
    run2: [
      '.......a....',
      '.......o....',
      '....oooooo..',
      '...obbbbbbo.',
      '...obvvvvbo.',
      '...obvwvvbo.',
      '...obbbbbbo.',
      '....oooooo..',
      '...oaaaaaao.',
      '.a.obbbbo...',
      'aa.oobbbboo.',
      '...oobbbboo.',
      '....obbbbo..',
      '...oo..oo...',
      '..ob....bo..',
      '.ooo....ooo.'
    ],
    run3: [
      '.......a....',
      '.......o....',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '..oaaaaaao..',
      'a..obbbbo...',
      'aa.oobbbboo.',
      '..oobbbboo..',
      '...obbbbo...',
      '....oo.oo...',
      '...ob...bo..',
      '..ooo...ooo.'
    ],
    jump: [
      '.....a......',
      '.....o......',
      '..oooooo....',
      '.obbbbbbo...',
      '.obvvvvbo...',
      '.obvwvvbo...',
      '.obbbbbbo...',
      '..oooooo....',
      '.oaaaaaao...',
      'a.obbbbo....',
      'aaoobbbboo..',
      '.oobbbboo...',
      '..oobbbbo...',
      '.oo.oo.oo...',
      '.obo....bo..',
      'ooo......ooo'
    ],
    fall: [
      '.......a....',
      '.......o....',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '..oaaaaaao..',
      '.aoobbbbo...',
      'aa.oobbbboo.',
      '..oobbbboo..',
      '...obbbbo...',
      '..oo...oo...',
      '.obo.....bo.',
      'ooo......ooo'
    ],
    wall: [
      '.......a....',
      '.......o....',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '..oaaaaaao..',
      'a..obbbbo...',
      'aa.oobbbboo.',
      '..oobbbbooo.',
      '...obbbbbo..',
      '...oo.obbo..',
      '...ob..oooo.',
      '..ooo.......'
    ],
    dash: [
      '........a...',
      '........o...',
      '...oooooooo.',
      '..obbbbbbbbo',
      '..obvvvvvvbo',
      '..obwvvvvvbo',
      '..obbbbbbbbo',
      '...oooooooo.',
      '.aoaaaaaao..',
      'aaobbbbo....',
      '.aobbbbboo..',
      '..obbbbbo...',
      '..obbbbbo...',
      '..oo.o.oo...',
      '.obo...obo..',
      'ooo.....ooo.'
    ],
    mantle: [
      '.....a..a...',
      '.....o..o...',
      '...oooooo...',
      '..obbbbbbo..',
      '..obvvvvbo..',
      '..obvwvvbo..',
      '..obbbbbbo..',
      '...oooooo...',
      '.aoaaaaaaoa.',
      'a..obbbbo..a',
      '...obbbbo...',
      '..oobbbboo..',
      '..oobbbboo..',
      '...oo.oo....',
      '..ob...bo...',
      '..oo...oo...'
    ]
  };

  var PLAYER_PALETTE = {
    o: COLORS.ink,
    b: COLORS.steel,
    m: COLORS.mist,
    d: COLORS.blue,
    v: COLORS.cyan,
    w: COLORS.white,
    a: COLORS.amber,
    c: COLORS.coral
  };

  // GOLDEN COURIER: body and armor become worked amber, while the ink outline
  // and cyan visor stay unchanged so the sprite reads on every vault theme.
  var GOLD_PALETTE = {
    o: COLORS.ink,
    b: '#c98a3e',
    m: '#ffcf5c',
    d: '#8f5528',
    v: COLORS.cyan,
    w: '#ffffff',
    a: '#fff2c4',
    c: COLORS.coral
  };

  var frameCache = {};
  var silhouetteCache = {};

  function buildFrame(rows, palette) {
    var m = makeCanvas(12, 16);
    palette = palette || PLAYER_PALETTE;
    for (var y = 0; y < 16; y++) {
      var row = rows[y] || '';
      for (var x = 0; x < 12; x++) {
        var ch = row[x];
        var col = palette[ch];
        if (col) fill(m.ctx, x, y, 1, 1, col);
      }
    }
    return m.canvas;
  }

  function getFrame(name, gold) {
    var key = name + (gold ? '|gold' : '');
    if (!frameCache[key]) {
      frameCache[key] = buildFrame(PLAYER_ROWS[name] || PLAYER_ROWS.idle0, gold ? GOLD_PALETTE : PLAYER_PALETTE);
    }
    return frameCache[key];
  }

  function getSilhouette(name, color) {
    var key = name + '|' + color;
    if (!silhouetteCache[key]) {
      var m = makeCanvas(12, 16);
      m.ctx.drawImage(getFrame(name), 0, 0);
      m.ctx.globalCompositeOperation = 'source-in';
      m.ctx.fillStyle = color;
      m.ctx.fillRect(0, 0, 12, 16);
      silhouetteCache[key] = m.canvas;
    }
    return silhouetteCache[key];
  }

  function drawPlayer(ctx, name, x, y, facing, opts) {
    opts = opts || {};
    var img = opts.silhouette ? getSilhouette(name, opts.silhouette) : getFrame(name, !!opts.gold);
    var stretch = Math.max(-1, Math.min(1, opts.stretch || 0));
    var h = 16 + Math.round(stretch * 3);
    var w = 12 - Math.round(Math.abs(stretch) * 2);
    var feetX = Math.round(x) + 4;
    var feetY = Math.round(y) + 13;

    if (!opts.silhouette) {
      // A soft visor light and a very faint body aura help the courier read
      // against the darkest vault themes.
      var gx = feetX + facing * 1;
      var gy = feetY - 11;
      var g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 16);
      g.addColorStop(0, 'rgba(169,198,224,0.10)');
      g.addColorStop(0.35, 'rgba(78,230,211,0.07)');
      g.addColorStop(1, 'rgba(78,230,211,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(gx - 16, gy - 16, 32, 32);
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha *= opts.alpha == null ? 1 : opts.alpha;
    ctx.translate(feetX, feetY);
    if (facing < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.round(-w / 2), -h, w, h);
    ctx.restore();
  }

  function drawWordmark(ctx, cx, y, t) {
    var scale = 4, tracking = 2;
    var a = 'SHARD', b = 'WALK';
    var wa = Font.measure(a, { scale: scale, tracking: tracking });
    var gap = 5;
    var wb = Font.measure(b, { scale: scale, tracking: tracking });
    var total = wa + gap + wb;
    var x = Math.round(cx - total / 2);
    var bob = Math.sin(t * 1.4) >= 0 ? 0 : -1;

    // extruded shadow
    Font.drawText(ctx, a, x + 2, y + 5 + bob, { scale: scale, tracking: tracking, color: '#070911' });
    Font.drawText(ctx, b, x + wa + gap + 2, y + 5 + bob, { scale: scale, tracking: tracking, color: '#070911' });
    Font.drawText(ctx, a, x + 1, y + 3 + bob, { scale: scale, tracking: tracking, color: COLORS.deep });
    Font.drawText(ctx, b, x + wa + gap + 1, y + 3 + bob, { scale: scale, tracking: tracking, color: COLORS.deep });
    Font.drawText(ctx, a, x, y + bob, { scale: scale, tracking: tracking, color: COLORS.white });
    Font.drawText(ctx, b, x + wa + gap, y + bob, { scale: scale, tracking: tracking, color: COLORS.cyan });

    // A small shard replaces the space between the words.
    drawDiamond(ctx, x + wa + Math.floor(gap / 2) - 1, y + 18 + bob, 4, COLORS.cyan, COLORS.white);

    // Baseline ticks.
    fill(ctx, x, y + 31 + bob, wa - 3, 1, 'rgba(255,207,92,0.7)');
    fill(ctx, x + wa + gap + 3, y + 31 + bob, wb - 3, 1, 'rgba(78,230,211,0.7)');
    return total;
  }

  /* ---------------------------------------------------------------------
     Terrain tiles. */
  function drawTile(ctx, themeId, px, py, tx, ty, n, seed) {
    var th = getTheme(themeId);
    var p = th.tile;
    var h1 = hash(tx, ty, seed);
    var h2 = hash(tx + 31, ty + 17, seed + 7);
    var x = px | 0, y = py | 0;

    fill(ctx, x, y, 16, 16, p.base);

    // Subtle brick masonry.
    var jointX = 5 + Math.floor(h1 * 7);
    fill(ctx, x + jointX, y + 9, 1, 7, p.seam);
    if (h2 > 0.45) fill(ctx, x, y + 9, 16, 1, p.seam);
    if (h1 > 0.55) fill(ctx, x + jointX + 5, y + 1, 1, 8, p.seam);

    // Lit top and shadowed bottom.
    if (!n.up) {
      fill(ctx, x, y, 16, 2, p.light);
      fill(ctx, x + (h2 > 0.5 ? 1 : 0), y, 15, 1, p.edge);
    } else {
      fill(ctx, x, y, 16, 1, 'rgba(0,0,0,0.10)');
    }
    if (!n.down) fill(ctx, x, y + 14, 16, 2, p.dark);
    if (!n.left) fill(ctx, x, y, 1, 16, p.light);
    if (!n.right) fill(ctx, x + 15, y, 1, 16, p.dark);

    // Weathering / cracks.
    if (h1 > 0.28) {
      var cx = x + 2 + Math.floor(h1 * 10);
      var cy = y + 4 + Math.floor(h2 * 5);
      fill(ctx, cx, cy, 1, 2, p.crack);
      fill(ctx, cx + 1, cy + 2, 1, 1, p.crack);
      fill(ctx, cx + 1, cy + 3, 1, 2, p.crack);
      if (h2 > 0.6) fill(ctx, cx + 2, cy + 4, 2, 1, p.crack);
    }
    if (h2 > 0.76) {
      fill(ctx, x + 3 + Math.floor(h1 * 8), y + 11, 2, 1, p.crack);
    }

    // Seeded chips in the exposed rim.
    if (!n.up) {
      for (var i = 0; i < 2; i++) {
        var mx = x + 1 + Math.floor(hash(tx + i, ty, seed) * 14);
        fill(ctx, mx, y + 2, 1, 1, p.moss);
        if (hash(tx + i * 3, ty, seed) > 0.58) fill(ctx, mx, y + 3, 1, 2, p.moss);
        if (hash(tx + i * 7, ty, seed) > 0.82) fill(ctx, mx + 1, y + 2, 2, 1, p.moss);
      }
    }

    // Theme-specific detail.
    if (themeId === 'walls' && h2 > 0.8) {
      fill(ctx, x + 2 + Math.floor(h1 * 11), y + 2, 2, 1, 'rgba(234,243,255,0.65)');
    } else if (themeId === 'locks' && h1 > 0.72) {
      fill(ctx, x + 7, y + 5, 1, 5, p.light);
      fill(ctx, x + 6, y + 6, 3, 1, p.light);
    } else if (themeId === 'cave' && !n.up && h1 > 0.67) {
      var gx = x + 4 + Math.floor(h2 * 8);
      fill(ctx, gx, y + 1, 1, 3, th.accent);
      fill(ctx, gx - 1, y + 1, 1, 1, th.accent);
      fill(ctx, gx + 1, y + 2, 1, 1, th.accent);
    } else if (themeId === 'depths' && h1 > 0.55) {
      fill(ctx, x + 2 + Math.floor(h2 * 9), y + 3, 4, 1, 'rgba(169,198,224,0.4)');
    } else if (themeId === 'keystone' && h2 > 0.72) {
      fill(ctx, x + 3 + Math.floor(h1 * 8), y + 6, 3, 1, p.edge);
      fill(ctx, x + 4 + Math.floor(h1 * 8), y + 5, 1, 3, p.edge);
    } else if (themeId === 'finale' && h1 > 0.52) {
      fill(ctx, x + 3 + Math.floor(h2 * 8), y + 4, 2, 1, p.moss);
      fill(ctx, x + 5 + Math.floor(h2 * 8), y + 5, 1, 2, p.moss);
    } else if (themeId === 'sky' && h2 > 0.8) {
      fill(ctx, x + 4, y + 5, 1, 2, p.edge);
    }
  }

  function drawOneWay(ctx, themeId, px, py, tx, seed) {
    var th = getTheme(themeId);
    var p = th.tile;
    var x = px | 0, y = py | 0;
    var h = hash(tx, 0, seed);
    fill(ctx, x, y + 1, 16, 5, p.dark);
    fill(ctx, x, y, 16, 2, p.base);
    fill(ctx, x, y, 16, 1, p.edge);
    fill(ctx, x + 1, y + 4, 14, 1, p.light);
    // brackets
    fill(ctx, x + 2, y + 6, 2, 4, p.dark);
    fill(ctx, x + 12, y + 6, 2, 4, p.dark);
    fill(ctx, x + 3, y + 9, 1, 2, p.base);
    fill(ctx, x + 12, y + 9, 1, 2, p.base);
    // rivets / wear
    fill(ctx, x + 4 + Math.floor(h * 3), y + 2, 1, 1, p.light);
    fill(ctx, x + 10 + Math.floor(h * 3), y + 2, 1, 1, p.light);
    if (th.accent2) fill(ctx, x + 7, y + 3, 2, 1, 'rgba(234,243,255,0.28)');
  }

  function drawSpike(ctx, themeId, px, py, dir, tx, ty) {
    var th = getTheme(themeId);
    var x = px | 0, y = py | 0;
    var metal = themeId === 'depths' || themeId === 'walls' ? COLORS.ice : COLORS.mist;
    var dark = themeId === 'cave' ? '#0c1a1b' : COLORS.blue;
    var glint = themeId === 'finale' || themeId === 'locks' ? th.accent : COLORS.white;
    var hazard = COLORS.coral;

    function spikeFloor(ox, height) {
      // stepped pixel triangle, base at y+14
      var base = y + 14;
      for (var r = 0; r < height; r++) {
        var t = r / height;
        var w = Math.max(1, Math.round(t * 4));
        var sx = x + ox + 2 - Math.floor(w / 2);
        var sy = base - height + r;
        fill(ctx, sx, sy, w, 1, metal);
        if (r < 2) fill(ctx, sx + Math.floor(w / 2), sy, 1, 1, glint);
        else fill(ctx, sx + Math.floor(w / 2), sy, 1, 1, dark);
      }
    }
    if (dir === '^') {
      fill(ctx, x, y + 14, 16, 2, dark);
      fill(ctx, x, y + 13, 16, 1, th.tile.seam);
      fill(ctx, x + 1, y + 15, 14, 1, hazard);
      spikeFloor(0, 9);
      spikeFloor(4, 12);
      spikeFloor(8, 8);
      spikeFloor(12, 10);
      fill(ctx, x, y + 12, 16, 1, dark);
    } else if (dir === 'v') {
      fill(ctx, x, y, 16, 2, dark);
      fill(ctx, x, y + 2, 16, 1, th.tile.seam);
      fill(ctx, x + 1, y, 14, 1, hazard);
      for (var k = 0; k < 4; k++) {
        var ox = k * 4;
        var height2 = k % 2 === 0 ? 9 : 12;
        for (var r2 = 0; r2 < height2; r2++) {
          var t2 = r2 / height2;
          var w2 = Math.max(1, Math.round(t2 * 4));
          var sx2 = x + ox + 2 - Math.floor(w2 / 2);
          var sy2 = y + 2 + r2;
          fill(ctx, sx2, sy2, w2, 1, metal);
          if (r2 < 2) fill(ctx, sx2 + Math.floor(w2 / 2), sy2, 1, 1, glint);
        }
      }
      fill(ctx, x, y + 12, 16, 1, dark);
    } else {
      var sign = dir === '>' ? 1 : -1;
      var edge = dir === '>' ? x : x + 16;
      fill(ctx, edge - (sign > 0 ? 0 : 2), y, 2, 16, dark);
      fill(ctx, edge - (sign > 0 ? 1 : 1), y + 2, 1, 12, hazard);
      for (var s = 0; s < 4; s++) {
        var height3 = s % 2 === 0 ? 8 : 12;
        for (var r3 = 0; r3 < height3; r3++) {
          var yy = y + s * 4 + 2 - Math.floor(Math.max(1, Math.round((r3 / height3) * 4)) / 2);
          var ww = Math.max(1, Math.round((r3 / height3) * 4));
          var xx = edge - sign * (1 + r3);
          fill(ctx, xx, yy, 2, Math.min(4, 16 - s * 4), metal);
          if (r3 < 2) fill(ctx, xx, yy, 1, 1, glint);
        }
      }
    }
  }

  function drawGate(ctx, px, py, color, open, t) {
    var x = px | 0, y = py | 0;
    open = Math.max(0, Math.min(1, open));
    var flick = Math.sin(t * 12 + px * 0.1) * 0.5 + 0.5;

    // glow behind the energy field
    ctx.save();
    var grd = ctx.createRadialGradient(x + 8, y + 8, 0, x + 8, y + 8, 16);
    grd.addColorStop(0, hexToRgba(color, 0.20 * (1 - open)));
    grd.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = grd;
    ctx.fillRect(x - 8, y - 8, 32, 32);
    ctx.restore();

    // frame
    fill(ctx, x, y, 2, 16, COLORS.deep);
    fill(ctx, x + 14, y, 2, 16, COLORS.deep);
    fill(ctx, x, y, 1, 16, COLORS.steel);
    fill(ctx, x + 15, y, 1, 16, COLORS.ink);
    fill(ctx, x + 1, y, 14, 2, COLORS.ink);
    fill(ctx, x + 2, y + 1, 12, 1, COLORS.steel);
    fill(ctx, x + 2, y + 14, 12, 2, COLORS.ink);
    fill(ctx, x + 2, y + 13, 12, 1, COLORS.blue);

    if (open < 0.98) {
      var field = (1 - open);
      var top = y + 3;
      var bottom = y + 15;
      var h = Math.max(0, Math.round(field * (bottom - top)));
      var start = top + Math.floor((bottom - top - h) / 2);
      ctx.save();
      ctx.globalAlpha = field;
      fill(ctx, x + 3, start, 10, h, hexToRgba(color, 0.20));
      for (var i = 0; i < 4; i++) {
        var by = start + 1 + i * 3 + (flick > 0.5 ? 0 : 1);
        if (by >= start && by < start + h) {
          fill(ctx, x + 4, by, 8, 1, color);
          fill(ctx, x + 5, by, 4, 1, COLORS.white);
          fill(ctx, x + 3, by, 1, 1, hexToRgba(color, 0.6));
        }
      }
      // center rune
      if (h > 5) {
        fill(ctx, x + 7, y + 7, 2, 1, COLORS.white);
        fill(ctx, x + 8, y + 8, 1, 2, color);
        fill(ctx, x + 7, y + 9, 1, 1, color);
      }
      ctx.restore();
    }
  }

  function drawPlate(ctx, px, py, color, pressed, t) {
    var x = px | 0, y = py | 0;
    var p = pressed ? 2 : 0;
    ctx.save();
    var grd = ctx.createRadialGradient(x + 8, y + 14, 0, x + 8, y + 14, 14);
    grd.addColorStop(0, hexToRgba(color, pressed ? 0.35 : 0.15));
    grd.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = grd;
    fill(ctx, x - 5, y, 26, 20, grd);
    ctx.restore();

    fill(ctx, x + 2, y + 13, 12, 3, COLORS.ink);
    fill(ctx, x + 3, y + 12, 10, 2, COLORS.blue);
    fill(ctx, x + 4, y + 11 + p, 8, 2, color);
    fill(ctx, x + 5, y + 11 + p, 6, 1, COLORS.white);
    fill(ctx, x + 3, y + 14, 2, 1, COLORS.steel);
    fill(ctx, x + 11, y + 14, 2, 1, COLORS.steel);
    if (pressed) {
      fill(ctx, x + 1, y + 10, 1, 1, color);
      fill(ctx, x + 14, y + 10, 1, 1, color);
    }
    // A floating letter plate makes the color pairing readable in a busy vault.
    fill(ctx, x + 4, y + 2, 8, 9, 'rgba(11,14,26,0.72)');
    fill(ctx, x + 5, y + 1, 6, 1, color);
    fill(ctx, x + 6, y + 10, 4, 1, color);
    if (window.Font) {
      window.Font.drawText(ctx, color === '#4ee6d3' ? 'A' : 'B', x + 8, y + 2, {
        align: 'center', scale: 1, color: color, tracking: 0, shadow: COLORS.ink
      });
    } else {
      fill(ctx, x + 7, y + 4, 2, 4, color);
    }
  }

  function drawDoor(ctx, px, py, themeId, top, bottom, t) {
    var th = getTheme(themeId);
    var x = px | 0, y = py | 0;
    fill(ctx, x, y, 16, 16, '#1a2233');
    fill(ctx, x + 1, y + 1, 14, 14, '#27344a');
    fill(ctx, x + 2, y + 2, 5, 12, '#31425c');
    fill(ctx, x + 9, y + 2, 5, 12, '#223048');
    fill(ctx, x + 7, y, 2, 16, COLORS.ink);
    if (top) fill(ctx, x, y, 16, 3, COLORS.ink);
    if (bottom) fill(ctx, x, y + 13, 16, 3, COLORS.ink);
    // rivets
    fill(ctx, x + 2, y + 3, 1, 1, COLORS.mist);
    fill(ctx, x + 13, y + 3, 1, 1, COLORS.mist);
    fill(ctx, x + 2, y + 12, 1, 1, COLORS.mist);
    fill(ctx, x + 13, y + 12, 1, 1, COLORS.mist);
    // keyhole / lock
    if (Math.floor((t * 2) % 2) === 0) {
      fill(ctx, x + 7, y + 7, 2, 2, th.accent);
      fill(ctx, x + 7, y + 9, 2, 2, hexToRgba(th.accent, 0.5));
    } else {
      fill(ctx, x + 7, y + 7, 2, 2, COLORS.amber);
      fill(ctx, x + 7, y + 9, 2, 2, 'rgba(255,207,92,0.5)');
    }
    fill(ctx, x + 6, y + 6, 1, 1, COLORS.ink);
  }

  function drawCrumble(ctx, px, py, themeId, seed, t, warning) {    var th = getTheme(themeId);
    var p = th.tile;
    var x = px | 0, y = py | 0;
    var h = hash(px, py, seed);
    var base = warning > 0 ? mix(p.base, COLORS.coral, warning * 0.3) : p.base;
    fill(ctx, x, y, 16, 15, base);
    fill(ctx, x, y, 16, 2, mix(p.light, COLORS.white, warning * 0.25));
    fill(ctx, x, y + 13, 16, 2, p.dark);
    // chunked silhouette
    fill(ctx, x, y, 2, 2, 'rgba(0,0,0,0)');
    if (h > 0.5) fill(ctx, x + 13, y, 3, 1, 'rgba(0,0,0,0)');
    // cracks
    fill(ctx, x + 4, y + 2, 1, 4, p.crack);
    fill(ctx, x + 5, y + 6, 1, 3, p.crack);
    fill(ctx, x + 6, y + 9, 1, 4, p.crack);
    fill(ctx, x + 10, y + 3, 1, 5, p.crack);
    fill(ctx, x + 9, y + 8, 1, 3, p.crack);
    fill(ctx, x + 11, y + 10, 2, 1, p.crack);
    // warning glow
    fill(ctx, x + 12, y + 2, 2, 2, warning > 0.4 ? COLORS.amber : p.edge);
    fill(ctx, x + 2, y + 11, 1, 1, p.edge);
    fill(ctx, x, y + 15, 16, 1, 'rgba(0,0,0,0.25)');
  }

  /* Updraft column. Non-solid wind drawn as rising pixel streaks plus a
     floor grate when the column stands on solid ground. */
  function drawVent(ctx, px, py, themeId, t, seed, opts) {
    opts = opts || {};
    var th = getTheme(themeId);
    var accent = th.accent2 || th.accent;
    var x = px | 0, y = py | 0;

    // Soft vertical wash, additive so it lights the masonry instead of
    // painting a flat rectangle over it.
    var grd = ctx.createLinearGradient(x, y + 16, x, y);
    grd.addColorStop(0, hexToRgba(accent, 0.15));
    grd.addColorStop(0.55, hexToRgba(accent, 0.06));
    grd.addColorStop(1, hexToRgba(accent, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, 16, 16);
    ctx.restore();

    // Faint rails keep a multi-tile column readable at a glance.
    fill(ctx, x, y, 1, 16, hexToRgba(accent, 0.10));
    fill(ctx, x + 15, y, 1, 16, hexToRgba(accent, 0.10));

    // Three streaks per tile, each on its own loop so the column never
    // visibly repeats.
    for (var i = 0; i < 3; i++) {
      var speed = 26 + i * 7;
      var phase = (t * speed + seed * 41 + i * 19) % 16;
      var top = y + 15 - Math.floor(phase);
      var len = 3 + ((i + Math.floor(seed * 7)) % 3);
      var sx = x + 3 + i * 4 + Math.round(Math.sin(t * 2.2 + seed * 5 + i * 1.7));
      for (var j = 0; j < len; j++) {
        var a = 0.62 - j * 0.13;
        if (a <= 0) break;
        fill(ctx, sx, top - j, 1, 1, hexToRgba(j === 0 ? COLORS.white : accent, a));
      }
    }

    // A couple of dust motes drift against the stream.
    for (var k = 0; k < 2; k++) {
      var mp = (t * (17 + k * 5) + seed * 13 + k * 9) % 16;
      var mx = x + 5 + k * 5 + Math.round(Math.sin(t * 1.7 + seed * 3 + k * 2.4) * 2);
      var my = y + 15 - Math.floor(mp);
      fill(ctx, mx, my, 1, 1, hexToRgba(COLORS.ice, 0.45 + 0.2 * Math.sin(t * 3 + k)));
    }

    if (opts.base) {
      // A bolted floor grate sits under the lowest vent tile.
      fill(ctx, x + 1, y + 12, 14, 3, COLORS.ink);
      fill(ctx, x + 2, y + 13, 12, 1, hexToRgba(accent, 0.55));
      fill(ctx, x + 2, y + 14, 12, 1, COLORS.steel);
      for (var g = 0; g < 4; g++) fill(ctx, x + 3 + g * 3, y + 12, 1, 3, COLORS.ice);
      fill(ctx, x + 2, y + 12, 2, 1, accent);
      fill(ctx, x + 12, y + 12, 2, 1, accent);
    } else if (opts.bottom) {
      fill(ctx, x + 2, y + 15, 12, 1, hexToRgba(accent, 0.22));
    }
  }

  /* Cracked masonry. Normal tile silhouette plus deep fracture lines and a
     pulsing accent glint that reads as "dash me" at 3x. */
  function drawCrackedWall(ctx, px, py, themeId, seed, t) {
    var th = getTheme(themeId);
    var p = th.tile;
    var x = px | 0, y = py | 0;
    var pulse = 0.55 + 0.35 * Math.sin(t * 3.6 + seed * 6);
    var accent = th.accent;

    fill(ctx, x, y, 16, 16, p.base);
    fill(ctx, x, y, 16, 1, p.light);
    fill(ctx, x, y + 15, 16, 1, p.dark);
    fill(ctx, x, y, 1, 16, p.light);
    fill(ctx, x + 15, y, 1, 16, p.dark);

    // Brick joints, offset so the block does not read as a plain tile.
    fill(ctx, x + 6, y + 1, 1, 6, p.seam);
    fill(ctx, x, y + 8, 16, 1, p.seam);
    fill(ctx, x + 11, y + 9, 1, 5, p.seam);
    fill(ctx, x + 2, y + 12, 4, 1, p.seam);

    // A chipped top-right corner.
    fill(ctx, x + 13, y + 1, 3, 2, p.dark);
    fill(ctx, x + 14, y + 3, 2, 1, p.dark);
    fill(ctx, x + 12, y + 1, 1, 1, mix(p.light, COLORS.white, 0.35));
    fill(ctx, x + 15, y + 4, 1, 1, p.light);

    // Faint accent edge marks the block as the one interactive piece of
    // masonry in the wall.
    fill(ctx, x, y + 2, 1, 12, hexToRgba(accent, 0.18 + 0.12 * pulse));
    fill(ctx, x + 15, y + 2, 1, 12, hexToRgba(accent, 0.10 + 0.08 * pulse));
    fill(ctx, x + 2, y, 12, 1, hexToRgba(accent, 0.22 + 0.12 * pulse));

    // Main fracture: a bright hairline over a dark shadow, so it survives the
    // dim vault themes and stays legible at 3x.
    var crack = [[3, 0], [4, 2], [3, 4], [5, 6], [4, 8], [6, 10], [5, 13], [6, 15]];
    var crackColor = mix(p.light, accent, 0.55);
    for (var i = 0; i < crack.length - 1; i++) {
      var ax = crack[i][0], ay = crack[i][1];
      var bx = crack[i + 1][0], by = crack[i + 1][1];
      var steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (var s = 0; s <= steps; s++) {
        var cx = x + ax + Math.round((bx - ax) * (s / steps));
        var cy = y + ay + Math.round((by - ay) * (s / steps));
        fill(ctx, cx, cy, 1, 1, crackColor);
        fill(ctx, cx + 1, cy, 1, 1, p.crack);
        if (s === 0 || s === steps) fill(ctx, cx, cy, 1, 1, hexToRgba(COLORS.ice, 0.8));
      }
    }
    // Branch fracture, drawn with the same bright edge.
    fill(ctx, x + 5, y + 6, 3, 1, crackColor);
    fill(ctx, x + 7, y + 7, 1, 2, crackColor);
    fill(ctx, x + 8, y + 9, 3, 1, crackColor);
    fill(ctx, x + 10, y + 10, 1, 3, crackColor);
    fill(ctx, x + 11, y + 13, 2, 1, crackColor);
    fill(ctx, x + 4, y + 3, 2, 1, crackColor);
    fill(ctx, x + 8, y + 10, 1, 1, p.crack);
    fill(ctx, x + 6, y + 7, 1, 1, p.crack);

    // Bold chips and glints at the fracture mouth.
    fill(ctx, x + 2, y + 13, 2, 1, p.dark);
    fill(ctx, x + 2, y + 12, 1, 1, p.light);
    fill(ctx, x + 12, y + 12, 2, 2, p.dark);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x + 8, y + 7, 0, x + 8, y + 7, 10);
    g.addColorStop(0, hexToRgba(accent, 0.30 * pulse));
    g.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - 1, y - 1, 18, 18);
    fill(ctx, x + 6, y + 5, 2, 2, hexToRgba(accent, 0.75 + 0.25 * pulse));
    fill(ctx, x + 7, y + 4, 1, 1, hexToRgba(COLORS.white, 0.9 * pulse));
    fill(ctx, x + 4, y + 8, 1, 1, hexToRgba(accent, 0.55));
    ctx.restore();
  }

  /* Timed plate: amber base plate plus a pixel clock ring that drains with
     the remaining gate time. */
  function drawTimedPlate(ctx, px, py, pressed, t, remaining, total) {
    var x = px | 0, y = py | 0;
    var amber = COLORS.amber;
    var p = pressed ? 2 : 0;
    var active = remaining > 0;
    var frac = active ? Math.max(0, Math.min(1, remaining / (total || 3))) : 0;
    var pulse = active ? 0.55 + 0.35 * Math.sin(t * 6) : 0.18;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x + 8, y + 6, 0, x + 8, y + 6, 13);
    g.addColorStop(0, hexToRgba(amber, active ? 0.22 + pulse * 0.12 : 0.08));
    g.addColorStop(1, hexToRgba(amber, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - 5, y - 6, 26, 26);
    ctx.restore();

    // Floor plate.
    fill(ctx, x + 2, y + 13, 12, 2, COLORS.ink);
    fill(ctx, x + 3, y + 12, 10, 2, COLORS.blue);
    fill(ctx, x + 4, y + 11 + p, 8, 2, amber);
    fill(ctx, x + 5, y + 11 + p, 6, 1, COLORS.white);
    fill(ctx, x + 3, y + 14, 2, 1, COLORS.steel);
    fill(ctx, x + 11, y + 14, 2, 1, COLORS.steel);
    if (pressed) {
      fill(ctx, x + 1, y + 10, 1, 1, amber);
      fill(ctx, x + 14, y + 10, 1, 1, amber);
    }

    // Clock face above the plate.
    fill(ctx, x + 3, y + 1, 10, 10, 'rgba(11,14,26,0.78)');
    fill(ctx, x + 4, y + 2, 8, 8, 'rgba(21,27,46,0.90)');
    fill(ctx, x + 4, y + 1, 8, 1, hexToRgba(amber, 0.55));
    fill(ctx, x + 3, y + 9, 1, 1, hexToRgba(amber, 0.35));
    fill(ctx, x + 12, y + 9, 1, 1, hexToRgba(amber, 0.35));

    // Twelve-segment ring. Filled segments are the time that remains.
    for (var i = 0; i < 12; i++) {
      var a = -Math.PI / 2 + (i / 12) * Math.PI * 2;
      var sx = x + 8 + Math.round(Math.cos(a) * 4);
      var sy = y + 6 + Math.round(Math.sin(a) * 4);
      var on = (i / 12) < frac;
      var col = on ? (i < 2 ? COLORS.white : amber) : 'rgba(60,82,122,0.75)';
      fill(ctx, sx, sy, 1, 1, col);
      if (on && i === 0) fill(ctx, sx, sy - 1, 1, 1, hexToRgba(amber, 0.6));
    }
    fill(ctx, x + 8, y + 6, 1, 1, active ? COLORS.white : COLORS.steel);
    // Small hand points at the draining edge.
    if (active) {
      var handA = -Math.PI / 2 + frac * Math.PI * 2;
      fill(ctx, x + 8 + Math.round(Math.cos(handA) * 2), y + 6 + Math.round(Math.sin(handA) * 2), 1, 1, COLORS.white);
    }
  }

  /* Amber energy gate. Closed bars are solid; `progress` 1 is fully open.
     A thin countdown strip rides above the topmost gate tile. */
  function drawEnergyGate(ctx, px, py, progress, t, remaining, total, isTop) {
    var x = px | 0, y = py | 0;
    var amber = COLORS.amber;
    progress = Math.max(0, Math.min(1, progress || 0));
    var field = 1 - progress;
    var warning = remaining > 0 && remaining < 0.5;
    var flick = warning ? (Math.sin(t * 42) > 0 ? 1.0 : 0.35) : 1.0;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x + 8, y + 8, 0, x + 8, y + 8, 15);
    g.addColorStop(0, hexToRgba(amber, 0.16 * field + 0.04));
    g.addColorStop(1, hexToRgba(amber, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - 7, y - 7, 30, 30);
    ctx.restore();

    // Iron frame and amber caps.
    fill(ctx, x, y, 2, 16, COLORS.deep);
    fill(ctx, x + 14, y, 2, 16, COLORS.deep);
    fill(ctx, x, y, 1, 16, COLORS.steel);
    fill(ctx, x + 15, y, 1, 16, COLORS.ink);
    fill(ctx, x + 1, y, 14, 2, COLORS.ink);
    fill(ctx, x + 2, y + 1, 12, 1, COLORS.steel);
    fill(ctx, x + 2, y + 14, 12, 2, COLORS.ink);
    fill(ctx, x + 2, y + 13, 12, 1, hexToRgba(amber, 0.22));
    fill(ctx, x + 1, y + 13, 1, 1, hexToRgba(amber, 0.55));
    fill(ctx, x + 14, y + 13, 1, 1, hexToRgba(amber, 0.55));

    if (field > 0.02) {
      var top = y + 3;
      var bottom = y + 13;
      var h = Math.max(1, Math.round(field * (bottom - top)));
      var start = top;
      for (var b = 0; b < 3; b++) {
        var bx = x + 4 + b * 3;
        fill(ctx, bx, start, 2, h, hexToRgba(amber, 0.32 * flick));
        fill(ctx, bx, start, 1, h, hexToRgba(amber, 0.82 * flick));
        if (b === 1) fill(ctx, bx + 1, start + 1, 1, Math.max(1, h - 2), hexToRgba(COLORS.white, 0.75 * flick));
      }
      // moving shimmer rungs
      var rung = Math.floor((t * 18) % 9);
      if (h > 3) {
        fill(ctx, x + 3, start + rung, 10, 1, hexToRgba(COLORS.white, 0.22 * flick));
      }
    } else {
      // Open state leaves three faint filaments so the frame still reads as
      // an energy gate rather than a bare ladder.
      for (var ob = 0; ob < 3; ob++) {
        var obx = x + 4 + ob * 3;
        fill(ctx, obx, y + 3, 1, 10, hexToRgba(amber, 0.10));
        fill(ctx, obx + 1, y + 4, 1, 8, hexToRgba(COLORS.white, 0.035));
      }
      var spark = Math.floor((t * 16) % 10);
      fill(ctx, x + 7, y + 3 + spark, 2, 1, hexToRgba(amber, 0.30));
      fill(ctx, x + 7, y + 7, 2, 1, hexToRgba(COLORS.white, 0.40));
    }

    if (isTop && (remaining > 0 || progress > 0.01)) {
      var bw = 12;
      var frac = total ? Math.max(0, Math.min(1, remaining / total)) : 0;
      fill(ctx, x + 2, y - 4, bw, 4, 'rgba(11,14,26,0.88)');
      fill(ctx, x + 2, y - 4, bw, 1, 'rgba(60,82,122,0.9)');
      var barColor = warning ? (Math.sin(t * 40) > 0 ? COLORS.coral : amber) : amber;
      fill(ctx, x + 3, y - 3, Math.max(0, Math.round((bw - 2) * frac)), 2, barColor);
      // third ticks make the short bar legible as a countdown.
      fill(ctx, x + 6, y - 3, 1, 2, 'rgba(11,14,26,0.7)');
      fill(ctx, x + 10, y - 3, 1, 2, 'rgba(11,14,26,0.7)');
      if (warning) fill(ctx, x + 7, y - 5, 2, 1, COLORS.coral);
    }
  }

  /* A floor-mounted brass coil. Two-frame shimmer plus a compression squash
     on launch; the silhouette stays readable at 480x270. */
  function drawBouncePad(ctx, px, py, themeId, t, squash, seed) {
    var th = getTheme(themeId);
    var x = px | 0, y = py | 0;
    squash = Math.max(0, Math.min(1, squash || 0));
    var frame = Math.floor(t * 9 + (seed || 0) * 3) % 2;
    var accent = th.accent2 || th.accent;
    var capY = y + 2 + Math.round(squash * 3);
    var coilTop = capY + 5;
    var baseY = y + 12;
    var pulse = 0.45 + 0.28 * Math.sin(t * 5 + (seed || 0) * 5) + squash * 0.35;

    // Armed glow: a cool/warm theme pulse under the cap, never a flat halo.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createRadialGradient(x + 8, capY + 5, 1, x + 8, capY + 5, 15);
    glow.addColorStop(0, hexToRgba(accent, Math.min(0.30, 0.10 + pulse * 0.12)));
    glow.addColorStop(0.55, hexToRgba(accent, Math.min(0.12, 0.04 + pulse * 0.06)));
    glow.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - 7, capY - 7, 30, 30);
    ctx.restore();

    // Floor shadow, bolted dark-iron base and inset housing.
    fill(ctx, x + 1, y + 15, 14, 1, 'rgba(5,7,14,0.55)');
    fill(ctx, x, baseY, 16, 4, '#151b2e');
    fill(ctx, x + 1, baseY, 14, 2, '#3c527a');
    fill(ctx, x + 2, y + 13, 12, 2, '#223052');
    fill(ctx, x + 1, y + 15, 14, 1, '#0b0e1a');
    fill(ctx, x + 2, y + 14, 2, 1, '#a9c6e0');
    fill(ctx, x + 12, y + 14, 2, 1, '#a9c6e0');

    // Side guide rails make the piston read as machinery, not a box.
    fill(ctx, x + 2, y + 7, 2, 6, '#223052');
    fill(ctx, x + 3, y + 7, 1, 6, '#6f8bb0');
    fill(ctx, x + 12, y + 7, 2, 6, '#223052');
    fill(ctx, x + 12, y + 7, 1, 6, '#6f8bb0');

    // Three light-steel coil bands, compressed toward the housing on launch.
    for (var i = 0; i < 3; i++) {
      var ry = Math.round(baseY - ((i + 1) / 3.35) * (baseY - coilTop));
      ry = Math.max(coilTop, Math.min(baseY - 1, ry));
      fill(ctx, x + 3, ry, 10, 1, '#2c4056');
      fill(ctx, x + 2, ry + 1, 12, 1, '#a9c6e0');
      fill(ctx, x + 4, ry + 1, 5, 1, '#eaf3ff');
      if (frame === 1) fill(ctx, x + 9, ry + 1, 2, 1, '#6f8bb0');
    }

    // Central piston shaft.
    fill(ctx, x + 7, coilTop, 2, baseY - coilTop, '#3c527a');
    fill(ctx, x + 8, coilTop, 1, baseY - coilTop, '#eaf3ff');
    fill(ctx, x + 6, coilTop + 1, 1, 1, '#151b2e');
    fill(ctx, x + 9, coilTop + 1, 1, 1, '#151b2e');

    // Bright top plate with a dark up-chevron.
    fill(ctx, x + 1, capY, 14, 1, '#0b0e1a');
    fill(ctx, x + 2, capY + 1, 12, 3, '#eaf3ff');
    fill(ctx, x + 3, capY + 1, 10, 1, '#ffffff');
    fill(ctx, x + 2, capY + 4, 12, 1, '#6f8bb0');
    fill(ctx, x + 1, capY + 1, 1, 3, '#a9c6e0');
    fill(ctx, x + 14, capY + 1, 1, 3, '#a9c6e0');
    fill(ctx, x + 7, capY, 2, 1, accent);
    fill(ctx, x + 7, capY + 1, 2, 1, '#0b0e1a');
    fill(ctx, x + 6, capY + 2, 4, 1, '#0b0e1a');
    fill(ctx, x + 5, capY + 3, 6, 1, '#0b0e1a');
    fill(ctx, x + 4, capY + 4, 2, 1, accent);
    fill(ctx, x + 10, capY + 4, 2, 1, accent);

    // Base warning ticks and a readable armed spark.
    fill(ctx, x + 4, y + 14, 2, 1, accent);
    fill(ctx, x + 10, y + 14, 2, 1, accent);
    if (frame === 0) fill(ctx, x + 1, capY + 1, 1, 1, hexToRgba(accent, 0.9));
    else fill(ctx, x + 14, capY + 1, 1, 1, hexToRgba(accent, 0.9));
  }

  function drawTorch(ctx, px, py, themeId, t, phase) {
    var th = getTheme(themeId);
    var x = (px | 0) + 8, y = py | 0;
    var flick = Math.floor(t * 9 + phase) % 3;
    var lean = flick === 0 ? -1 : flick === 1 ? 0 : 1;

    // Glow centered on the flame, not the top tip.
    var gx = x, gy = y + 5;
    var grd = ctx.createRadialGradient(gx, gy, 0, gx, gy, 18);
    grd.addColorStop(0, th.torch.glow);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grd;
    ctx.fillRect(gx - 18, gy - 18, 36, 36);
    ctx.restore();

    // Floor brazier: splayed tripod legs, wide shallow bowl, fire on top.
    fill(ctx, x - 5, y + 14, 10, 1, COLORS.ink);
    fill(ctx, x - 4, y + 13, 2, 2, COLORS.steel);
    fill(ctx, x + 3, y + 13, 2, 2, COLORS.steel);
    fill(ctx, x - 1, y + 12, 2, 2, COLORS.ink);
    fill(ctx, x - 3, y + 13, 6, 1, COLORS.steel);

    // Wide cup, rim and side handles.
    fill(ctx, x - 6, y + 10, 12, 2, COLORS.ink);
    fill(ctx, x - 5, y + 8, 10, 3, COLORS.steel);
    fill(ctx, x - 6, y + 8, 12, 1, COLORS.mist);
    fill(ctx, x - 7, y + 9, 1, 2, COLORS.steel);
    fill(ctx, x + 6, y + 9, 1, 2, COLORS.steel);
    fill(ctx, x - 3, y + 10, 6, 1, COLORS.ink);

    // Fire: broad fan rising from the bowl, with a centered bright core.
    fill(ctx, x - 4 + lean, y + 7, 9, 1, th.torch.outer);
    fill(ctx, x - 3 + lean, y + 6, 7, 1, th.torch.outer);
    fill(ctx, x - 2 + lean, y + 5, 5, 1, th.torch.mid);
    fill(ctx, x - 2 + lean, y + 4, 4, 1, th.torch.mid);
    fill(ctx, x - 1 + lean, y + 3, 3, 1, th.torch.outer);
    fill(ctx, x + lean, y + 2, 1, 1, th.torch.mid);
    fill(ctx, x - 1, y + 5, 2, 2, th.torch.core);

    // Loose ember drifting to one side.
    if (flick === 0) fill(ctx, x + 5, y + 4, 1, 1, th.torch.mid);
    else if (flick === 2) fill(ctx, x - 5, y + 3, 1, 1, th.torch.outer);
  }

  function drawVine(ctx, px, py, themeId, t, seed, length) {
    var th = getTheme(themeId);
    var x = px | 0;
    var y = py | 0;
    var len = length || 22;
    var sway = Math.round(Math.sin(t * 0.9 + seed * 3) * 1.5);
    var color = themeId === 'finale' ? 'rgba(78,230,211,0.55)' : 'rgba(120,150,108,0.62)';
    var leaf = themeId === 'finale' ? COLORS.cyan : (themeId === 'locks' ? COLORS.violet : COLORS.lime);
    for (var i = 0; i < len; i++) {
      var xx = x + 8 + Math.round(Math.sin((i / len) * 2.2 + t * 0.8 + seed) * 1.2) + (i > len * 0.6 ? sway : 0);
      fill(ctx, xx, y + i, 1, 1, color);
      if (i === 5 || i === 11 || i === 17) {
        fill(ctx, xx + (i % 2 ? -1 : 1), y + i, 2, 1, leaf);
      }
    }
    fill(ctx, x + 8, y, 2, 1, COLORS.ink);
  }

  function drawWater(ctx, px, py, width, themeId, t) {
    var th = getTheme(themeId);
    var x = px | 0, y = py | 0;
    fill(ctx, x, y, width, 2, hexToRgba(th.accent, 0.4));
    for (var i = 0; i < width; i += 4) {
      var off = Math.round(Math.sin(t * 1.7 + i * 0.13) * 1.5);
      fill(ctx, x + i, y + off, 3, 1, hexToRgba(th.accent, 0.55));
      fill(ctx, x + i + 1, y + 2 + off, 2, 1, 'rgba(11,14,26,0.25)');
    }
    fill(ctx, x, y + 3, width, 8, 'rgba(11,14,26,0.35)');
  }

  /* Deterministic set dressing. These are background props only: no physics,
     no hazards and no loot are drawn on top of them. */
  function drawDressing(ctx, type, px, py, themeId, seed, opts) {
    opts = opts || {};
    var th = getTheme(themeId);
    var tc = th.tile;
    var x = px | 0, y = py | 0;
    var j = Math.floor(hash(seed, 3, 17) * 3);
    if (type === 'rubble') {
      fill(ctx, x + 1, y - 2, 5, 2, tc.dark);
      fill(ctx, x + 5, y - 4, 5, 4, tc.base);
      fill(ctx, x + 10, y - 2, 4, 2, tc.dark);
      fill(ctx, x + 3, y - 3, 2, 1, tc.light);
      fill(ctx, x + 7, y - 5, 3, 1, tc.edge);
      fill(ctx, x + 11, y - 3, 1, 1, tc.light);
    } else if (type === 'pillar') {
      fill(ctx, x + 1, y - 2, 14, 2, tc.dark);
      fill(ctx, x + 3, y - 3, 10, 1, tc.base);
      fill(ctx, x + 4, y - 13, 8, 10, tc.base);
      fill(ctx, x + 4, y - 13, 2, 10, tc.light);
      fill(ctx, x + 11, y - 13, 1, 10, tc.dark);
      fill(ctx, x + 4, y - 14, 3, 1, tc.edge);
      fill(ctx, x + 9, y - 14, 2, 1, tc.edge);
      fill(ctx, x + 6, y - 15, 2, 1, tc.edge);
      fill(ctx, x + 5, y - 9, 1, 3, tc.crack);
    } else if (type === 'brazier') {
      fill(ctx, x + 3, y - 2, 2, 2, tc.dark);
      fill(ctx, x + 11, y - 2, 2, 2, tc.dark);
      fill(ctx, x + 6, y - 2, 1, 2, tc.dark);
      fill(ctx, x + 3, y - 5, 10, 2, tc.dark);
      fill(ctx, x + 4, y - 6, 8, 2, tc.base);
      fill(ctx, x + 3, y - 7, 10, 1, tc.edge);
      fill(ctx, x + 6, y - 6, 4, 1, '#2a2330');
      fill(ctx, x + 5, y - 4, 1, 1, th.accent);
    } else if (type === 'crate') {
      fill(ctx, x + 3, y - 10, 10, 10, tc.dark);
      fill(ctx, x + 4, y - 9, 8, 8, tc.base);
      fill(ctx, x + 4, y - 9, 8, 1, tc.light);
      fill(ctx, x + 4, y - 2, 8, 1, tc.dark);
      fill(ctx, x + 5, y - 8, 1, 6, tc.dark);
      fill(ctx, x + 10, y - 8, 1, 6, tc.dark);
      fill(ctx, x + 4, y - 6, 8, 1, tc.edge);
      fill(ctx, x + 7, y - 5, 2, 2, tc.edge);
    } else if (type === 'roots') {
      for (var r = 0; r < 4; r++) {
        var rx = x + 3 + r * 3 + Math.floor(hash(seed, r, 5) * 2);
        var rh = 4 + Math.floor(hash(r, seed, 9) * 7);
        for (var i = 0; i < rh; i++) {
          fill(ctx, rx + (i % 3 === 0 ? 1 : 0), y - i, 1, 1, tc.dark);
          if (i % 4 === 2) fill(ctx, rx + 1, y - i, 1, 1, th.accent);
        }
      }
    } else if (type === 'puddle') {
      fill(ctx, x + 2, y - 1, 12, 1, 'rgba(11,14,26,0.55)');
      fill(ctx, x + 4, y - 2, 8, 1, 'rgba(11,14,26,0.45)');
      fill(ctx, x + 5, y - 2, 3, 1, hexToRgba(th.accent, 0.28));
      fill(ctx, x + 10, y - 1, 2, 1, hexToRgba(th.accent2 || th.accent, 0.16));
    } else if (type === 'arch') {
      fill(ctx, x - 1, y - 12, 3, 12, tc.base);
      fill(ctx, x + 13, y - 9, 3, 9, tc.base);
      fill(ctx, x - 1, y - 13, 4, 1, tc.edge);
      fill(ctx, x + 12, y - 10, 4, 1, tc.edge);
      fill(ctx, x + 2, y - 14, 9, 2, tc.base);
      fill(ctx, x + 4, y - 15, 4, 1, tc.edge);
      fill(ctx, x + 6, y - 14, 2, 1, tc.dark);
      fill(ctx, x + 2, y - 8, 11, 1, tc.dark);
      fill(ctx, x + 1, y - 2, 4, 2, tc.dark);
      fill(ctx, x + 12, y - 2, 4, 2, tc.dark);
    } else if (type === 'relief') {
      if (!opts.mount) return;
      fill(ctx, x + 2, y + 2, 12, 12, tc.edge);
      fill(ctx, x + 3, y + 3, 10, 10, tc.dark);
      fill(ctx, x + 4, y + 4, 8, 8, hexToRgba(th.accent, 0.10));
      fill(ctx, x + 7, y + 5, 2, 1, hexToRgba(th.accent, 0.55));
      fill(ctx, x + 6, y + 6, 4, 1, hexToRgba(th.accent, 0.35));
      fill(ctx, x + 7, y + 7, 2, 2, hexToRgba(th.accent, 0.45));
      fill(ctx, x + 5, y + 10, 6, 1, tc.dark);
      if (opts.mount === 'left' || opts.mount === 'both') {
        fill(ctx, x, y + 2, 2, 12, tc.dark);
        fill(ctx, x + 1, y + 4, 1, 8, tc.edge);
      }
      if (opts.mount === 'right' || opts.mount === 'both') {
        fill(ctx, x + 14, y + 2, 2, 12, tc.dark);
        fill(ctx, x + 14, y + 4, 1, 8, tc.edge);
      }
    } else if (type === 'chain') {
      if (opts.anchorY == null) return;
      if (opts.anchorY < y) {
        fill(ctx, x + 7, opts.anchorY, 3, 1, tc.edge);
        fill(ctx, x + 8, opts.anchorY + 1, 1, y - opts.anchorY - 1, tc.edge);
        fill(ctx, x + 9, opts.anchorY + 1, 1, y - opts.anchorY - 1, tc.dark);
      }
      var len = 8 + j * 3;
      for (var c = 0; c < len; c += 3) {
        fill(ctx, x + 8 + (c % 2 ? 1 : 0), y + c, 2, 1, tc.edge);
        fill(ctx, x + 8, y + c + 1, 1, 2, tc.dark);
      }
      fill(ctx, x + 8, y + len, 2, 2, tc.edge);
    }
  }

  function drawDiamond(ctx, cx, cy, r, color, light) {
    var x = Math.round(cx), y = Math.round(cy);
    for (var i = 0; i <= r; i++) {
      var w = Math.max(1, Math.round((i / r) * r * 1.2));
      fill(ctx, x - w, y - r + i, w * 2 + 1, 1, color);
      fill(ctx, x - w, y + r - i, w * 2 + 1, 1, color);
    }
    fill(ctx, x - 1, y - 2, 2, 3, light || COLORS.white);
  }

  /* Compact 9x9 ability glyphs for the HUD, level cards and banners. */
  function drawAbilityIcon(ctx, x, y, kind, color, opts) {
    opts = opts || {};
    var s = Math.max(1, opts.scale || 1);
    x = Math.round(x);
    y = Math.round(y);
    var main = color || COLORS.cyan;
    var ink = opts.ink || COLORS.ink;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (kind === 'web') {
      fill(ctx, 4, 0, 1, 9, main);
      fill(ctx, 0, 4, 9, 1, main);
      fill(ctx, 1, 1, 2, 2, main);
      fill(ctx, 6, 1, 2, 2, main);
      fill(ctx, 1, 6, 2, 2, main);
      fill(ctx, 6, 6, 2, 2, main);
      fill(ctx, 3, 3, 3, 3, main);
      fill(ctx, 4, 4, 1, 1, COLORS.white);
      fill(ctx, 3, 3, 1, 1, ink);
      fill(ctx, 5, 5, 1, 1, ink);
    } else if (kind === 'blink') {
      for (var i = 0; i < 4; i++) {
        fill(ctx, 1 + i, 4 - i, 1, 1, main);
        fill(ctx, 1 + i, 4 + i, 1, 1, main);
        fill(ctx, 5 + i, 4 - i, 1, 1, main);
        fill(ctx, 5 + i, 4 + i, 1, 1, main);
      }
      fill(ctx, 2, 4, 2, 1, COLORS.white);
      fill(ctx, 6, 4, 2, 1, COLORS.white);
      fill(ctx, 2, 4, 1, 1, ink);
      fill(ctx, 6, 4, 1, 1, ink);
    } else if (kind === 'pulse') {
      fill(ctx, 3, 0, 3, 1, main);
      fill(ctx, 3, 8, 3, 1, main);
      fill(ctx, 0, 3, 1, 3, main);
      fill(ctx, 8, 3, 1, 3, main);
      fill(ctx, 2, 1, 1, 1, main);
      fill(ctx, 6, 1, 1, 1, main);
      fill(ctx, 2, 7, 1, 1, main);
      fill(ctx, 6, 7, 1, 1, main);
      fill(ctx, 1, 2, 1, 1, main);
      fill(ctx, 7, 2, 1, 1, main);
      fill(ctx, 1, 6, 1, 1, main);
      fill(ctx, 7, 6, 1, 1, main);
      fill(ctx, 3, 3, 3, 3, ink);
      fill(ctx, 4, 4, 1, 1, COLORS.white);
      fill(ctx, 3, 4, 1, 1, main);
      fill(ctx, 5, 4, 1, 1, main);
      fill(ctx, 4, 3, 1, 1, main);
      fill(ctx, 4, 5, 1, 1, main);
    }
    ctx.restore();
  }

  function drawShard(ctx, px, py, t, seed, opts) {
    opts = opts || {};
    var bob = Math.round(Math.sin(t * 2.2 + seed) * 1.5);
    var x = Math.round(px) + 8;
    var y = Math.round(py) + 8 + bob;
    var pulse = 0.55 + 0.25 * Math.sin(t * 3 + seed);

    // SHARD SENSE: a soft pulsing halo and a short rising beacon. Drawn only
    // for uncollected shards by the world loop; collision and pickup are
    // untouched.
    if (opts.sense) {
      var sense = 0.5 + 0.5 * Math.sin(t * 2.6 + seed * 1.3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var halo = ctx.createRadialGradient(x, y, 2, x, y, 20 + sense * 4);
      halo.addColorStop(0, hexToRgba(COLORS.cyan, 0.17 + sense * 0.08));
      halo.addColorStop(0.55, hexToRgba(COLORS.cyan, 0.08 + sense * 0.04));
      halo.addColorStop(1, hexToRgba(COLORS.cyan, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(x - 26, y - 26, 52, 52);

      var beam = ctx.createLinearGradient(x, y - 34, x, y + 8);
      beam.addColorStop(0, hexToRgba(COLORS.cyan, 0));
      beam.addColorStop(0.55, hexToRgba(COLORS.cyan, 0.10 + sense * 0.05));
      beam.addColorStop(1, hexToRgba(COLORS.white, 0.20 + sense * 0.08));
      ctx.fillStyle = beam;
      ctx.fillRect(x - 1, y - 34, 3, 42);
      fill(ctx, x - 3 + Math.round(Math.sin(t * 1.7 + seed) * 2), y - 24, 1, 6, hexToRgba(COLORS.cyan, 0.35));
      ctx.restore();

      // Two pixel rings breathe around the shard.
      var r1 = 10 + Math.round(sense * 3);
      for (var a = 0; a < 28; a++) {
        var ang = (a / 28) * Math.PI * 2;
        var rx = Math.round(Math.cos(ang) * r1);
        var ry = Math.round(Math.sin(ang) * (r1 * 0.72));
        fill(ctx, x + rx, y + ry, 1, 1, hexToRgba(COLORS.cyan, 0.18 + sense * 0.18));
      }
      var r2 = 6 + Math.round((1 - sense) * 2);
      for (var b = 0; b < 20; b++) {
        var ang2 = (b / 20) * Math.PI * 2;
        fill(ctx, x + Math.round(Math.cos(ang2) * r2), y + Math.round(Math.sin(ang2) * r2 * 0.7), 1, 1,
          hexToRgba(COLORS.ice, 0.22 + (1 - sense) * 0.14));
      }
    }

    var grd = ctx.createRadialGradient(x, y, 0, x, y, 15);
    grd.addColorStop(0, 'rgba(78,230,211,' + (0.20 * pulse) + ')');
    grd.addColorStop(1, 'rgba(78,230,211,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grd;
    ctx.fillRect(x - 15, y - 15, 30, 30);
    ctx.restore();

    // 9x11 diamond
    fill(ctx, x, y - 7, 1, 1, COLORS.ice);
    fill(ctx, x - 1, y - 6, 3, 1, COLORS.cyan);
    fill(ctx, x - 2, y - 5, 5, 3, COLORS.cyan);
    fill(ctx, x - 3, y - 2, 7, 3, COLORS.cyan);
    fill(ctx, x - 2, y + 1, 5, 3, COLORS.cyan);
    fill(ctx, x - 1, y + 4, 3, 1, COLORS.ice);
    fill(ctx, x, y + 5, 1, 1, COLORS.white);
    fill(ctx, x - 1, y - 4, 2, 3, COLORS.white);
    fill(ctx, x, y - 2, 2, 2, COLORS.ice);
    fill(ctx, x + 1, y + 2, 1, 1, COLORS.ice);
    // small orbit glints
    var a = t * 2.4 + seed;
    fill(ctx, x + Math.round(Math.cos(a) * 8), y + Math.round(Math.sin(a) * 8), 1, 1, COLORS.white);
    fill(ctx, x + Math.round(Math.cos(a + 2.5) * 6), y + Math.round(Math.sin(a + 2.5) * 7), 1, 1, COLORS.cyan);
  }

  /* ------------------------------------------------------------ secret chest */
  /* Wood-and-iron chest with a lid that lifts in about half a second. The
     warm glow, light shaft and motes are drawn behind the body so the pixel
     chest stays crisp. */
  function drawChest(ctx, cx, baseY, open, t) {
    open = Math.max(0, Math.min(1, open));
    var ease = open * open * (3 - 2 * open);
    var x = Math.round(cx);
    var bodyTop = Math.round(baseY - 30);
    var glowY = bodyTop + 4;

    // Warm radial glow and a narrow light shaft.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createRadialGradient(x, glowY, 2, x, glowY, 78);
    glow.addColorStop(0, hexToRgba(COLORS.amber, 0.12 + ease * 0.24));
    glow.addColorStop(0.38, hexToRgba(COLORS.amber, 0.05 + ease * 0.11));
    glow.addColorStop(1, hexToRgba(COLORS.amber, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - 80, glowY - 80, 160, 160);

    if (ease > 0.02) {
      var shaftH = 78 * ease;
      var topY = glowY - shaftH;
      var shaft = ctx.createLinearGradient(x, topY, x, glowY);
      shaft.addColorStop(0, hexToRgba(COLORS.amber, 0));
      shaft.addColorStop(0.62, hexToRgba(COLORS.amber, 0.055 * ease));
      shaft.addColorStop(1, hexToRgba(COLORS.amber, 0.15 * ease));
      ctx.fillStyle = shaft;
      ctx.beginPath();
      ctx.moveTo(x - 20, glowY);
      ctx.lineTo(x + 20, glowY);
      ctx.lineTo(x + 50, topY);
      ctx.lineTo(x - 50, topY);
      ctx.closePath();
      ctx.fill();
      var core = ctx.createLinearGradient(x, topY, x, glowY);
      core.addColorStop(0, hexToRgba(COLORS.white, 0));
      core.addColorStop(1, hexToRgba(COLORS.amber, 0.13 * ease));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(x - 8, glowY);
      ctx.lineTo(x + 8, glowY);
      ctx.lineTo(x + 19, topY);
      ctx.lineTo(x - 19, topY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Ground shadow and feet.
    fill(ctx, x - 52, baseY, 104, 3, 'rgba(5,7,14,0.55)');
    fill(ctx, x - 44, baseY + 1, 88, 2, 'rgba(5,7,14,0.32)');
    fill(ctx, x - 38, baseY - 3, 9, 4, '#241309');
    fill(ctx, x + 29, baseY - 3, 9, 4, '#241309');
    fill(ctx, x - 36, baseY - 3, 5, 2, '#8f5528');
    fill(ctx, x + 31, baseY - 3, 5, 2, '#8f5528');

    // Body shell, planks and iron bands.
    fill(ctx, x - 44, bodyTop, 88, 30, '#241309');
    fill(ctx, x - 42, bodyTop + 2, 84, 26, '#7a4a28');
    fill(ctx, x - 42, bodyTop + 2, 84, 4, '#a86a36');
    fill(ctx, x - 42, bodyTop + 22, 84, 6, '#4a2b18');
    for (var p = -1; p <= 1; p++) {
      fill(ctx, x + p * 24, bodyTop + 3, 1, 24, '#5a351d');
      fill(ctx, x + p * 24 + 1, bodyTop + 3, 1, 24, 'rgba(217,160,78,0.22)');
    }
    var bands = [-39, 33];
    for (var b = 0; b < bands.length; b++) {
      var bx = x + bands[b];
      fill(ctx, bx, bodyTop, 7, 29, '#20242e');
      fill(ctx, bx + 1, bodyTop + 1, 5, 27, '#4a5568');
      fill(ctx, bx + 2, bodyTop + 2, 3, 25, '#2a3240');
      for (var ry = 4; ry < 26; ry += 7) {
        fill(ctx, bx + 2, bodyTop + ry, 3, 1, '#a9c6e0');
        fill(ctx, bx + 3, bodyTop + ry, 1, 1, '#eaf3ff');
      }
    }
    fill(ctx, x - 44, bodyTop, 88, 1, '#d9a04e');
    fill(ctx, x - 44, bodyTop + 1, 88, 1, '#8f5528');
    fill(ctx, x - 44, bodyTop + 28, 88, 2, '#1a0f08');
    fill(ctx, x - 44, bodyTop + 2, 2, 26, '#4a2b18');
    fill(ctx, x + 42, bodyTop + 2, 2, 26, '#4a2b18');

    // Open interior with a small heap of gold.
    if (ease > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ease * 1.6);
      fill(ctx, x - 37, bodyTop - 5, 74, 10, '#1a0f08');
      fill(ctx, x - 33, bodyTop - 2, 66, 5, '#5a351d');
      for (var c = 0; c < 7; c++) {
        var coinX = x - 28 + c * 8 + Math.round(Math.sin(c * 2.1 + t * 1.4) * 1);
        var coinY = bodyTop - 2 + (c % 2);
        fill(ctx, coinX, coinY, 6, 3, '#8f5528');
        fill(ctx, coinX + 1, coinY, 4, 2, COLORS.amber);
        fill(ctx, coinX + 2, coinY, 1, 1, '#fff2c4');
      }
      var innerGlow = ctx.createRadialGradient(x, bodyTop, 1, x, bodyTop, 30);
      innerGlow.addColorStop(0, hexToRgba(COLORS.amber, 0.32 * ease));
      innerGlow.addColorStop(1, hexToRgba(COLORS.amber, 0));
      ctx.fillStyle = innerGlow;
      ctx.fillRect(x - 34, bodyTop - 30, 68, 60);
      ctx.restore();
    }

    // Lid. Rows narrow toward the top, and the whole piece lifts and compresses
    // as the chest opens.
    var lidH = Math.round(20 - ease * 8);
    var lidLift = Math.round(ease * 22);
    var lidBottom = bodyTop + 2 - lidLift;
    var lidTop = lidBottom - lidH;
    for (var r = 0; r < lidH; r++) {
      var v = lidH <= 1 ? 1 : r / (lidH - 1);
      var half = Math.round(44 * (0.62 + 0.38 * v));
      fill(ctx, x - half - 1, lidTop + r, (half + 1) * 2, 1, '#241309');
      fill(ctx, x - half, lidTop + r, half * 2, 1, '#7a4a28');
      if (r < 3) fill(ctx, x - half + 1, lidTop + r, half * 2 - 2, 1, '#a86a36');
      if (r === lidH - 1) fill(ctx, x - half + 1, lidTop + r, half * 2 - 2, 1, '#d9a04e');
    }
    for (var lr = 0; lr < lidH; lr++) {
      var lv = lidH <= 1 ? 1 : lr / (lidH - 1);
      var lh = Math.round(44 * (0.62 + 0.38 * lv));
      for (var lb = 0; lb < bands.length; lb++) {
        var lbx = x + (bands[lb] < 0 ? -28 : 28);
        if (Math.abs(lbx - x) + 3 > lh) continue;
        fill(ctx, lbx - 1, lidTop + lr, 7, 1, '#20242e');
        fill(ctx, lbx, lidTop + lr, 5, 1, '#4a5568');
        fill(ctx, lbx + 1, lidTop + lr, 3, 1, '#2a3240');
        if (lr % 6 === 2) fill(ctx, lbx + 2, lidTop + lr, 2, 1, '#a9c6e0');
      }
    }
    // Hinges at the back. When the lid lifts, two short iron arms keep it
    // visibly attached to the body instead of floating.
    if (ease > 0.02) {
      var armH = Math.max(1, bodyTop - lidBottom);
      fill(ctx, x - 43, lidBottom, 5, armH, '#241309');
      fill(ctx, x + 38, lidBottom, 5, armH, '#241309');
      fill(ctx, x - 42, lidBottom + 1, 3, Math.max(1, armH - 1), '#4a5568');
      fill(ctx, x + 39, lidBottom + 1, 3, Math.max(1, armH - 1), '#4a5568');
      fill(ctx, x - 42, lidBottom + 1, 1, Math.max(1, armH - 1), '#a9c6e0');
      fill(ctx, x + 41, lidBottom + 1, 1, Math.max(1, armH - 1), '#a9c6e0');
    }
    fill(ctx, x - 43, lidBottom - 3, 7, 4, '#20242e');
    fill(ctx, x + 36, lidBottom - 3, 7, 4, '#20242e');
    fill(ctx, x - 42, lidBottom - 2, 5, 2, '#6f8bb0');
    fill(ctx, x + 37, lidBottom - 2, 5, 2, '#6f8bb0');

    // Brass hasp and lock plate.
    fill(ctx, x - 6, lidBottom - 9, 12, 9, '#241309');
    fill(ctx, x - 5, lidBottom - 8, 10, 7, '#8f5528');
    fill(ctx, x - 4, lidBottom - 7, 8, 5, COLORS.amber);
    fill(ctx, x - 2, lidBottom - 6, 4, 2, '#fff2c4');
    fill(ctx, x - 1, lidBottom - 4, 2, 3, COLORS.ink);
    fill(ctx, x - 5, bodyTop + 7, 10, 12, '#241309');
    fill(ctx, x - 4, bodyTop + 8, 8, 10, '#8f5528');
    fill(ctx, x - 3, bodyTop + 9, 6, 8, COLORS.amber);
    fill(ctx, x - 2, bodyTop + 10, 4, 1, '#fff2c4');
    fill(ctx, x - 1, bodyTop + 12, 2, 3, COLORS.ink);

    // Rising dust motes and a few star sparkles.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var m = 0; m < 18; m++) {
      var ph = (t * 0.26 + m * 0.0937) % 1;
      var mx = x + Math.round(Math.sin(m * 2.7 + t * 1.3) * (8 + ph * 32)) + (m % 2 ? -1 : 1) * Math.round(ph * 7);
      var my = glowY - Math.round(ph * 64);
      var ma = (1 - ph) * (0.25 + 0.45 * ease) * ease;
      if (ma > 0.02) fill(ctx, mx, my, m % 4 === 0 ? 2 : 1, 1, hexToRgba(m % 3 ? COLORS.amber : COLORS.white, ma));
    }
    for (var s = 0; s < 5; s++) {
      var sa = 0.5 + 0.5 * Math.sin(t * 3.4 + s * 1.9);
      if (sa < 0.55 * ease) continue;
      var sx2 = x - 38 + s * 19 + Math.round(Math.sin(t * 0.9 + s) * 3);
      var sy2 = glowY - 20 - (s % 3) * 11;
      fill(ctx, sx2, sy2, 1, 1, hexToRgba(COLORS.white, Math.min(1, sa) * ease));
      fill(ctx, sx2 - 1, sy2, 3, 1, hexToRgba(COLORS.amber, 0.4 * ease));
      fill(ctx, sx2, sy2 - 1, 1, 3, hexToRgba(COLORS.amber, 0.4 * ease));
    }
    ctx.restore();
  }

  function drawChestIcon(ctx, kind, x, y, color) {
    x = Math.round(x);
    y = Math.round(y);
    var c = color || COLORS.ice;
    if (kind === 'courier') {
      fill(ctx, x + 3, y + 1, 4, 4, c);
      fill(ctx, x + 4, y + 2, 2, 1, COLORS.ink);
      fill(ctx, x + 2, y + 5, 6, 4, c);
      fill(ctx, x + 3, y + 6, 4, 2, COLORS.ink);
      fill(ctx, x + 4, y + 6, 2, 1, COLORS.cyan);
      fill(ctx, x + 1, y + 8, 1, 2, c);
      fill(ctx, x + 8, y + 8, 1, 2, c);
    } else if (kind === 'sense') {
      for (var i = 0; i < 9; i++) {
        var a = (i / 9) * Math.PI * 2;
        fill(ctx, x + 5 + Math.round(Math.cos(a) * 4), y + 5 + Math.round(Math.sin(a) * 4), 1, 1, c);
      }
      fill(ctx, x + 4, y + 1, 2, 1, COLORS.cyan);
      fill(ctx, x + 3, y + 2, 4, 2, COLORS.cyan);
      fill(ctx, x + 2, y + 4, 6, 2, COLORS.cyan);
      fill(ctx, x + 3, y + 6, 4, 2, COLORS.cyan);
      fill(ctx, x + 4, y + 8, 2, 1, COLORS.white);
      fill(ctx, x + 4, y + 3, 2, 3, c);
    } else if (kind === 'key') {
      fill(ctx, x + 1, y + 1, 5, 5, c);
      fill(ctx, x + 2, y + 2, 3, 3, COLORS.ink);
      fill(ctx, x + 3, y + 3, 1, 1, c);
      fill(ctx, x + 5, y + 4, 4, 2, c);
      fill(ctx, x + 7, y + 6, 2, 1, c);
      fill(ctx, x + 8, y + 6, 1, 2, c);
      fill(ctx, x + 6, y + 6, 1, 2, c);
    } else if (kind === 'infinite') {
      fill(ctx, x + 1, y + 3, 3, 1, c);
      fill(ctx, x + 6, y + 3, 3, 1, c);
      fill(ctx, x, y + 4, 2, 2, c);
      fill(ctx, x + 4, y + 4, 2, 2, c);
      fill(ctx, x + 8, y + 4, 2, 2, c);
      fill(ctx, x + 1, y + 6, 3, 1, c);
      fill(ctx, x + 6, y + 6, 3, 1, c);
    } else if (kind === 'close') {
      fill(ctx, x + 1, y + 1, 2, 2, c);
      fill(ctx, x + 7, y + 1, 2, 2, c);
      fill(ctx, x + 3, y + 3, 4, 4, c);
      fill(ctx, x + 2, y + 4, 1, 2, c);
      fill(ctx, x + 7, y + 4, 1, 2, c);
      fill(ctx, x + 1, y + 7, 2, 2, c);
      fill(ctx, x + 7, y + 7, 2, 2, c);
    }
  }

  function drawKey(ctx, px, py, t, themeId) {
    var th = getTheme(themeId);
    var bob = Math.round(Math.sin(t * 2 + px) * 1.5);
    var x = Math.round(px) + 8;
    var y = Math.round(py) + 8 + bob;
    var grd = ctx.createRadialGradient(x, y, 0, x, y, 14);
    grd.addColorStop(0, 'rgba(255,207,92,0.22)');
    grd.addColorStop(1, 'rgba(255,207,92,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grd;
    ctx.fillRect(x - 14, y - 14, 28, 28);
    ctx.restore();

    fill(ctx, x - 5, y - 4, 5, 5, COLORS.ink);
    fill(ctx, x - 4, y - 3, 3, 3, COLORS.amber);
    fill(ctx, x - 3, y - 2, 1, 1, COLORS.white);
    fill(ctx, x, y - 1, 6, 2, COLORS.amber);
    fill(ctx, x, y + 1, 1, 1, COLORS.amber);
    fill(ctx, x + 3, y - 1, 1, 3, COLORS.amber);
    fill(ctx, x + 5, y - 1, 1, 2, COLORS.amber);
    fill(ctx, x + 4, y + 1, 1, 1, COLORS.amber);
    fill(ctx, x + 1, y - 1, 3, 1, COLORS.white);
  }

  function drawPortal(ctx, px, py, themeId, t, size) {
    var th = getTheme(themeId);
    var cx = Math.round(px) + 8;
    var base = Math.round(py) + 16;
    var h = size === 'big' ? 48 : 34;
    var w = size === 'big' ? 30 : 22;
    var cy = base - h / 2;
    var glowR = size === 'big' ? 54 : 38;

    var grd = ctx.createRadialGradient(cx, cy, 2, cx, cy, glowR);
    grd.addColorStop(0, 'rgba(78,230,211,0.24)');
    grd.addColorStop(0.5, 'rgba(78,230,211,0.08)');
    grd.addColorStop(1, 'rgba(78,230,211,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grd;
    ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);
    ctx.restore();

    // stone arch
    drawPortalRing(ctx, cx, cy, w * 0.68, h * 0.55, 2, COLORS.ink);
    drawPortalRing(ctx, cx, cy, w * 0.64, h * 0.52, 2, th.far);
    drawPortalRing(ctx, cx, cy, w * 0.58, h * 0.47, 2, th.mid);

    // energy rings
    var ringW = w * 0.48;
    var ringH = h * 0.4;
    drawPortalRing(ctx, cx, cy, ringW, ringH, 1, hexToRgba(COLORS.cyan, 0.6));
    drawPortalRing(ctx, cx, cy, ringW * (0.72 + 0.05 * Math.sin(t * 2)), ringH * (0.72 + 0.05 * Math.sin(t * 2)), 2, COLORS.cyan);
    drawPortalRing(ctx, cx, cy, ringW * 0.42, ringH * 0.42, 1, COLORS.white);

    // core
    var pulse = 0.6 + 0.2 * Math.sin(t * 3);
    fill(ctx, cx - Math.round(ringW * 0.25), cy - Math.round(ringH * 0.3), Math.max(3, Math.round(ringW * 0.5)), Math.max(4, Math.round(ringH * 0.6)), hexToRgba(th.accent, pulse));
    fill(ctx, cx - 1, cy - 5, 2, 10, COLORS.white);
    fill(ctx, cx - 2, cy - 2, 1, 4, COLORS.ice);

    // orbiting pixels
    for (var i = 0; i < 5; i++) {
      var a = t * (1.2 + i * 0.13) + i * 1.7;
      var ox = Math.round(Math.cos(a) * ringW * 0.9);
      var oy = Math.round(Math.sin(a) * ringH * 0.65);
      fill(ctx, cx + ox, cy + oy, i % 2 ? 2 : 1, 1, i % 2 ? COLORS.cyan : COLORS.white);
    }
    // base step
    fill(ctx, cx - w * 0.5, base - 2, w, 2, COLORS.ink);
    fill(ctx, cx - w * 0.42, base - 3, w * 0.84, 1, th.tile.edge);
    return { x: cx, y: cy };
  }

  function drawPortalRing(ctx, cx, cy, rx, ry, thickness, color) {
    // Fill an ellipse ring from horizontal spans, keeping hard pixel edges.
    ctx.fillStyle = color;
    var steps = Math.ceil(ry * 2);
    for (var i = 0; i <= steps; i++) {
      var v = i / steps * 2 - 1;
      var yy = Math.round(cy + v * ry);
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - v * v)));
      if (w <= 0) continue;
      var innerW = Math.round((rx - thickness) * Math.sqrt(Math.max(0, 1 - v * v)));
      ctx.fillRect(Math.round(cx - w), yy, Math.max(1, w - innerW), 1);
      ctx.fillRect(Math.round(cx + innerW), yy, Math.max(1, w - innerW), 1);
    }
  }

  function drawMedal(ctx, cx, cy, kind) {
    var col = kind === 'gold' ? COLORS.amber : kind === 'silver' ? COLORS.ice : kind === 'bronze' ? '#c97a50' : COLORS.blue;
    var dark = kind === 'gold' ? '#b87a32' : kind === 'silver' ? COLORS.mist : kind === 'bronze' ? '#8a4a3a' : COLORS.deep;
    var light = kind === 'gold' ? '#fff2c4' : COLORS.white;
    cx = Math.round(cx); cy = Math.round(cy);

    // Dark rim, then a two-tone coin face with a pixel edge.
    for (var i = -7; i <= 7; i++) {
      var w = Math.floor(Math.sqrt(Math.max(0, 49 - i * i)));
      fill(ctx, cx - w, cy + i, w * 2 + 1, 1, COLORS.ink);
    }
    for (var j = -6; j <= 6; j++) {
      var ww = Math.floor(Math.sqrt(Math.max(0, 36 - j * j)));
      var shade = j > 2 ? dark : col;
      fill(ctx, cx - ww, cy + j, ww * 2 + 1, 1, shade);
    }
    // rim light and a small four-point star.
    fill(ctx, cx - 5, cy - 4, 2, 1, light);
    fill(ctx, cx - 6, cy - 3, 1, 2, light);
    fill(ctx, cx - 1, cy - 4, 3, 1, light);
    fill(ctx, cx - 2, cy - 3, 5, 1, light);
    fill(ctx, cx - 3, cy - 2, 7, 1, light);
    fill(ctx, cx - 2, cy - 1, 5, 1, light);
    fill(ctx, cx - 1, cy, 3, 1, light);
    fill(ctx, cx + 3, cy + 3, 2, 1, dark);
    fill(ctx, cx - 5, cy + 4, 3, 1, dark);
  }

  function drawShardPip(ctx, x, y, filled, accent) {
    var c = accent || COLORS.cyan;
    x = Math.round(x);
    y = Math.round(y);
    var edge = filled ? c : COLORS.steel;
    var inside = filled ? c : 'rgba(34,48,82,0.55)';
    fill(ctx, x + 3, y, 1, 1, edge);
    fill(ctx, x + 2, y + 1, 3, 1, edge);
    fill(ctx, x + 1, y + 2, 5, 1, edge);
    fill(ctx, x, y + 3, 7, 3, edge);
    fill(ctx, x + 1, y + 6, 5, 1, edge);
    fill(ctx, x + 2, y + 7, 3, 1, edge);
    fill(ctx, x + 3, y + 8, 1, 1, edge);
    if (filled) {
      fill(ctx, x + 2, y + 2, 3, 2, COLORS.ice);
      fill(ctx, x + 1, y + 4, 4, 2, c);
      fill(ctx, x + 2, y + 5, 1, 2, COLORS.white);
      fill(ctx, x + 4, y + 5, 1, 1, COLORS.white);
    } else {
      fill(ctx, x + 2, y + 3, 3, 3, inside);
      fill(ctx, x + 3, y + 4, 1, 1, COLORS.mist);
    }
  }

  function drawLock(ctx, x, y, color) {
    x = Math.round(x);
    y = Math.round(y);
    fill(ctx, x + 1, y, 4, 1, color || COLORS.mist);
    fill(ctx, x, y + 1, 1, 3, color || COLORS.mist);
    fill(ctx, x + 5, y + 1, 1, 3, color || COLORS.mist);
    fill(ctx, x, y + 4, 6, 5, color || COLORS.mist);
    fill(ctx, x + 2, y + 6, 2, 1, COLORS.ink);
    fill(ctx, x + 3, y + 7, 1, 1, COLORS.ink);
  }

  function drawPillar(ctx, px, py, themeId, seed) {
    var th = getTheme(themeId);
    var x = Math.round(px) + 3;
    var y = Math.round(py);
    var h = 4 + Math.floor(hash(px, py, seed) * 4);
    var w = 9 + Math.floor(hash(py, px, seed) * 5);
    fill(ctx, x, y - h * 16, w, h * 16, 'rgba(11,14,26,0.28)');
    fill(ctx, x + w - 2, y - h * 16, 2, h * 16, 'rgba(60,82,122,0.14)');
    for (var i = 0; i < h; i++) {
      if (hash(i, px, seed) > 0.6) fill(ctx, x, y - i * 16, w, 1, 'rgba(60,82,122,0.15)');
    }
  }

  function drawTitleScene(ctx, t) {
    // Small foreground silhouette tableaux for the title screen.
    // A distant portal ring, a courier on a broken ledge and drifting shards.
    // Courier, 2x, standing on a foreground ruin.
    var idle = getFrame('idle0');
    fill(ctx, 50, 214, 72, 4, 'rgba(11,14,26,0.85)');
    fill(ctx, 52, 213, 60, 1, 'rgba(185,138,95,0.55)');
    fill(ctx, 58, 218, 46, 10, 'rgba(11,14,26,0.65)');
    fill(ctx, 60, 218, 3, 8, 'rgba(60,82,122,0.25)');
    fill(ctx, 98, 218, 2, 6, 'rgba(60,82,122,0.2)');
    var bob = Math.sin(t * 1.8) > 0 ? 0 : -1;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(idle, 0, 0, 12, 16, 68, 182 + bob, 24, 32);
    ctx.restore();
    var gx = 80, gy = 190 + bob;
    var cg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 16);
    cg.addColorStop(0, 'rgba(78,230,211,0.11)');
    cg.addColorStop(1, 'rgba(78,230,211,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = cg;
    ctx.fillRect(gx - 16, gy - 16, 32, 32);
    ctx.restore();
    drawDiamond(ctx, 126, 192 + Math.sin(t * 1.3) * 3, 3, 'rgba(78,230,211,0.5)', 'rgba(234,243,255,0.75)');

    var px = 397, py = 155;
    var grd = ctx.createRadialGradient(px, py, 2, px, py, 50);
    grd.addColorStop(0, 'rgba(78,230,211,0.16)');
    grd.addColorStop(1, 'rgba(78,230,211,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grd;
    ctx.fillRect(px - 50, py - 50, 100, 100);
    ctx.restore();
    drawPortalRing(ctx, px, py, 17, 25, 2, 'rgba(78,230,211,0.55)');
    drawPortalRing(ctx, px, py, 12, 19, 1, 'rgba(234,243,255,0.7)');
    fill(ctx, px - 2, py - 4, 4, 9, 'rgba(78,230,211,0.5)');
    drawDiamond(ctx, 80 + Math.sin(t * 0.4) * 3, 96 + Math.cos(t * 0.5) * 2, 3, 'rgba(78,230,211,0.5)', 'rgba(234,243,255,0.8)');
    drawDiamond(ctx, 118 + Math.cos(t * 0.3) * 4, 164 + Math.sin(t * 0.6) * 2, 2, 'rgba(255,207,92,0.4)', 'rgba(234,243,255,0.7)');
  }

  function hexToRgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.substr(0, 2), 16);
    var g = parseInt(h.substr(2, 2), 16);
    var b = parseInt(h.substr(4, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function mix(hexA, hexB, t) {
    var a = hexToRgb(hexA), b = hexToRgb(hexB);
    var r = Math.round(a[0] + (b[0] - a[0]) * t);
    var g = Math.round(a[1] + (b[1] - a[1]) * t);
    var bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }

  window.Sprites = {
    COLORS: COLORS,
    THEMES: THEMES,
    getTheme: getTheme,
    hash: hash,
    drawPlayer: drawPlayer,
    getPlayerFrame: getFrame,
    getPlayerSilhouette: getSilhouette,
    drawWordmark: drawWordmark,
    drawTile: drawTile,
    drawOneWay: drawOneWay,
    drawSpike: drawSpike,
    drawGate: drawGate,
    drawPlate: drawPlate,
    drawVent: drawVent,
    drawCrackedWall: drawCrackedWall,
    drawTimedPlate: drawTimedPlate,
    drawEnergyGate: drawEnergyGate,
    drawDoor: drawDoor,
    drawCrumble: drawCrumble,
    drawBouncePad: drawBouncePad,
    drawTorch: drawTorch,
    drawDressing: drawDressing,
    drawVine: drawVine,
    drawWater: drawWater,
    drawShard: drawShard,
    drawChest: drawChest,
    drawChestIcon: drawChestIcon,
    drawKey: drawKey,
    drawPortal: drawPortal,
    drawMedal: drawMedal,
    drawShardPip: drawShardPip,
    drawLock: drawLock,
    drawPillar: drawPillar,
    drawDiamond: drawDiamond,
    drawAbilityIcon: drawAbilityIcon,
    drawTitleScene: drawTitleScene,
    hexToRgba: hexToRgba,
    mix: mix
  };
})();
