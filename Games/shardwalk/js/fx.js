/* SHARDWALK - layered pixel backgrounds, particles, trails and post effects. */
(function () {
  'use strict';

  var W = 480, H = 270;
  var C = null;
  var ctxRef = null;
  var themeId = 'ruins';
  var theme = null;
  var seed = 1;
  var time = 0;
  var particles = [];
  var afterimages = [];
  var airBursts = [];
  var motes = [];
  var stars = [];
  var flashState = null;
  var shakeAmount = 0;
  var shakeEnabled = true;
  var hitstopTime = 0;
  var vignetteGradient = null;
  var levelSeed = 1;
  var rngState = 1;

  function init(id, levelSeedValue, shotMode) {
    themeId = id || 'ruins';
    theme = Sprites.getTheme(themeId);
    C = Sprites.COLORS;
    seed = levelSeedValue || 1;
    levelSeed = seed;
    rngState = (seed * 2654435761) >>> 0;
    time = 0;
    particles = [];
    afterimages = [];
    airBursts = [];
    flashState = null;
    shakeAmount = 0;
    hitstopTime = 0;
    stars = [];
    motes = [];
    vignetteGradient = null;

    var starCount = Math.round(60 * (theme.starAmount || 0));
    for (var i = 0; i < starCount; i++) {
      stars.push({
        x: Math.floor(rand() * W),
        y: Math.floor(rand() * 155),
        size: rand() > 0.82 ? 2 : 1,
        phase: rand() * Math.PI * 2,
        bright: 0.35 + rand() * 0.65
      });
    }

    var moteCount = 34;
    for (var m = 0; m < moteCount; m++) {
      motes.push({
        x: rand() * W,
        y: rand() * H,
        vx: 0,
        vy: 0,
        size: rand() > 0.85 ? 2 : 1,
        phase: rand() * Math.PI * 2,
        alpha: 0.15 + rand() * 0.4,
        kind: rand()
      });
    }
  }

  // Small deterministic PRNG so particle fields are reproducible in screenshots.
  function rand() {
    rngState += 0x6D2B79F5;
    var t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(a, b) { return a + rand() * (b - a); }

  function box(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x | 0, y | 0, w | 0, h | 0);
  }

  function drawRing(ctx, cx, cy, rx, ry, thickness, color) {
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

  function setSeed(s) {
    seed = s;
    rngState = (s * 2654435761) >>> 0;
  }

  function update(dt, camera) {
    time += dt;
    if (shakeAmount > 0) shakeAmount = Math.max(0, shakeAmount - dt * 42);
    if (flashState) {
      flashState.time -= dt;
      if (flashState.time <= 0) flashState = null;
    }

    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += (p.gravity || 0) * dt;
      p.vx *= (1 - (p.drag || 0) * dt);
      p.vy *= (1 - (p.drag || 0) * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.swirl) {
        var ang = p.swirl * dt;
        var s = Math.sin(ang), c = Math.cos(ang);
        var nvx = p.vx * c - p.vy * s;
        p.vy = p.vx * s + p.vy * c;
        p.vx = nvx;
      }
    }

    for (var a = afterimages.length - 1; a >= 0; a--) {
      var im = afterimages[a];
      im.life -= dt;
      if (im.life <= 0) afterimages.splice(a, 1);
    }

    for (var ab = airBursts.length - 1; ab >= 0; ab--) {
      airBursts[ab].life -= dt;
      if (airBursts[ab].life <= 0) airBursts.splice(ab, 1);
    }

    updateMotes(dt, camera);
  }

  function updateMotes(dt, camera) {
    var kind = theme.ambient || 'ash';
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      if (kind === 'snow') {
        m.vy = 10 + m.size * 5;
        m.vx = Math.sin(time * 0.7 + m.phase) * 7 - 4;
      } else if (kind === 'ash') {
        m.vy = 4 + m.size * 2;
        m.vx = -5 + Math.sin(time * 0.5 + m.phase) * 4;
      } else if (kind === 'spark' || kind === 'ember') {
        m.vy = -12 - m.size * 7;
        m.vx = Math.sin(time * 0.8 + m.phase) * 6;
      } else if (kind === 'bubble') {
        m.vy = -8 - m.size * 4;
        m.vx = Math.sin(time * 1.1 + m.phase) * 3;
      } else {
        m.vy = Math.sin(time * 0.4 + m.phase) * 3 + 1;
        m.vx = 3 + Math.cos(time * 0.3 + m.phase) * 3;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -4) m.y = H + 4;
      if (m.y > H + 4) m.y = -4;
      if (m.x < -4) m.x = W + 4;
      if (m.x > W + 4) m.x = -4;
    }
  }

  function shake(amount) {
    if (!shakeEnabled) return;
    shakeAmount = Math.min(9, shakeAmount + amount);
  }

  function hitstop(seconds) {
    hitstopTime = Math.max(hitstopTime, seconds);
  }

  function flash(color, alpha, duration) {
    flashState = { color: color || '#eaf3ff', alpha: alpha == null ? 0.8 : alpha, time: duration || 0.1, dur: duration || 0.1 };
  }

  function getShakeOffset() {
    if (shakeAmount <= 0.1) return { x: 0, y: 0 };
    return {
      x: Math.round((rand() * 2 - 1) * shakeAmount),
      y: Math.round((rand() * 2 - 1) * shakeAmount * 0.7)
    };
  }

  function addAfterimage(frame, x, y, facing, stretch, accent, duration) {
    afterimages.push({
      frame: frame, x: x, y: y, facing: facing, stretch: stretch || 0,
      life: duration || 0.2, max: duration || 0.2, color: accent || C.cyan
    });
  }

  /* ------------------------------------------------------------- particles */
  function particle(o) {
    particles.push({
      x: o.x, y: o.y,
      vx: o.vx || 0, vy: o.vy || 0,
      life: o.life || 0.4, max: o.life || 0.4,
      size: o.size || 1, color: o.color || C.ice,
      gravity: o.gravity || 0, drag: o.drag || 0,
      additive: !!o.additive, swirl: o.swirl || 0,
      shape: o.shape || 'square'
    });
  }

  function burst(x, y, n, colors, opts) {
    opts = opts || {};
    for (var i = 0; i < n; i++) {
      var ang = opts.angle == null ? rand() * Math.PI * 2 : opts.angle + range(-opts.spread || -0.8, opts.spread || 0.8);
      var speed = range(opts.speedMin || 20, opts.speedMax || 100);
      particle({
        x: x + range(-opts.radius || -2, opts.radius || 2),
        y: y + range(-opts.radius || -2, opts.radius || 2),
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: range(opts.lifeMin || 0.2, opts.lifeMax || 0.55),
        size: opts.size || (rand() > 0.8 ? 2 : 1),
        color: colors[Math.floor(rand() * colors.length)],
        gravity: opts.gravity || 0, drag: opts.drag || 0,
        additive: opts.additive, swirl: opts.swirl || 0
      });
    }
  }

  function jumpDust(x, y) {
    burst(x, y, 6, [C.mist, C.ice, '#d6e8f5'], {
      angle: -Math.PI / 2, spread: 1.4, speedMin: 20, speedMax: 58,
      lifeMin: 0.18, lifeMax: 0.36, gravity: 140, drag: 2.5, radius: 2
    });
  }

  // Small grit kicked off the wall face by a wall spring. `dir` is the wall
  // side: 1 for a wall on the right, -1 for a wall on the left.
  function wallJumpDust(x, y, dir) {
    burst(x, y, 5, [C.mist, C.ice, C.steel], {
      angle: dir > 0 ? Math.PI : 0, spread: 1.0, speedMin: 24, speedMax: 78,
      lifeMin: 0.14, lifeMax: 0.30, gravity: 120, drag: 2.2, radius: 2
    });
  }

  function landDust(x, y, impact) {
    var n = Math.min(18, 4 + Math.round(impact / 45));
    burst(x, y, n, [C.mist, C.ice, C.white], {
      angle: Math.PI, spread: 2.8, speedMin: 16, speedMax: 92,
      lifeMin: 0.14, lifeMax: 0.4, gravity: 300, drag: 3, radius: 3
    });
    if (impact > 260) shake(Math.min(3.5, impact / 120));
  }

  function footDust(x, y, dir) {
    burst(x, y, 2, [C.mist, C.steel], {
      angle: dir > 0 ? Math.PI : 0, spread: 0.8, speedMin: 8, speedMax: 30,
      lifeMin: 0.12, lifeMax: 0.26, gravity: 80, drag: 2, radius: 1
    });
  }

  function dashBurst(x, y, dir) {
    burst(x, y, 12, [C.cyan, C.white, C.ice], {
      angle: dir > 0 ? Math.PI : 0, spread: 1.05, speedMin: 40, speedMax: 170,
      lifeMin: 0.12, lifeMax: 0.32, drag: 2.4, additive: true, radius: 3
    });
    burst(x, y, 5, [C.steel, C.mist], {
      angle: Math.PI, spread: 1.6, speedMin: 20, speedMax: 80,
      lifeMin: 0.16, lifeMax: 0.32, gravity: 30, drag: 1.5, radius: 2
    });
  }

  /* Double jump. A saturated-blue mini dash: four silhouettes stacked below
     the courier (the trail points down the ascent), an elongated burst ring,
     short speed streaks, blue sparks and a brief cobalt screen tint. */
  function airJumpBurst(x, y, facing) {
    var cx = x + 4;
    var cy = y + 9;
    var frames = ['fall', 'jump', 'jump', 'jump'];
    for (var i = 0; i < 4; i++) {
      addAfterimage(frames[i], x - facing * (1 + i), y + 12 + i * 4,
        facing, 0, C.azure, 0.18 + i * 0.006);
    }
    airBursts.push({ x: cx, y: cy, life: 0.18, max: 0.18, facing: facing });
    burst(cx, cy, 10, [C.azure, '#8ec5ff', C.white, C.ice], {
      angle: -Math.PI / 2, spread: 1.05, speedMin: 30, speedMax: 120,
      lifeMin: 0.14, lifeMax: 0.32, gravity: -40, drag: 2.2, additive: true, radius: 3
    });
    burst(cx, cy, 4, [C.white, C.azure], {
      angle: -Math.PI / 2, spread: 0.55, speedMin: 50, speedMax: 145,
      lifeMin: 0.1, lifeMax: 0.2, drag: 2.6, additive: true, radius: 1
    });
    flash(C.azure, 0.085, 0.09);
    shake(0.8);
  }

  function shardBurst(x, y) {
    burst(x, y, 20, [C.cyan, C.white, C.ice, C.lime], {
      speedMin: 20, speedMax: 120, lifeMin: 0.35, lifeMax: 0.8,
      gravity: 40, drag: 1.3, additive: true, radius: 2
    });
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      particle({
        x: x, y: y, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55,
        life: 0.4, size: 1, color: C.white, additive: true, drag: 2.2
      });
    }
    shake(1.2);
  }

  function deathBurst(x, y) {
    burst(x, y, 26, [C.coral, C.amber, C.white, C.steel, C.ice], {
      speedMin: 40, speedMax: 190, lifeMin: 0.28, lifeMax: 0.75,
      gravity: 380, drag: 0.5, radius: 4
    });
    flash(C.white, 0.6, 0.08);
    shake(4.5);
  }

  function gateBurst(x, y, color) {
    burst(x, y, 10, [color, C.white, C.ice], {
      speedMin: 20, speedMax: 90, lifeMin: 0.18, lifeMax: 0.42,
      additive: true, drag: 1.8, radius: 3
    });
  }

  function crumbleDust(x, y) {
    burst(x, y, 9, [C.mist, C.steel, C.deep], {
      speedMin: 10, speedMax: 65, lifeMin: 0.2, lifeMax: 0.5,
      gravity: 420, drag: 0.3, radius: 4
    });
  }

  function springBurst(x, y, themeId) {
    var th = Sprites.getTheme(themeId || 'ruins');
    burst(x, y, 15, [C.amber, '#ffe6a3', C.white, C.ice], {
      angle: -Math.PI / 2, spread: 1.45, speedMin: 35, speedMax: 150,
      lifeMin: 0.2, lifeMax: 0.55, gravity: 210, drag: 1.4, radius: 3
    });
    burst(x, y - 2, 8, [th.accent, th.accent2 || C.cyan], {
      angle: -Math.PI / 2, spread: 1.2, speedMin: 20, speedMax: 90,
      lifeMin: 0.16, lifeMax: 0.4, gravity: 120, drag: 1.8, additive: true, radius: 2
    });
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2;
      particle({
        x: x, y: y + 2, vx: Math.cos(a) * 42, vy: Math.sin(a) * 18,
        life: 0.32, size: 1, color: '#ffe6a3', additive: true, drag: 2.4
      });
    }
  }

  function ventBurst(x, y, themeId) {
    var th = Sprites.getTheme(themeId || 'ruins');
    var accent = th.accent2 || th.accent;
    burst(x, y, 8, [C.ice, C.mist, accent], {
      angle: -Math.PI / 2, spread: 1.2, speedMin: 18, speedMax: 68,
      lifeMin: 0.18, lifeMax: 0.46, gravity: -40, drag: 1.4, additive: true, radius: 3
    });
    burst(x, y, 4, [C.white], {
      angle: -Math.PI / 2, spread: 0.6, speedMin: 26, speedMax: 84,
      lifeMin: 0.14, lifeMax: 0.3, gravity: -10, drag: 2, radius: 1
    });
  }

  function crackBurst(x, y, themeId) {
    var th = Sprites.getTheme(themeId || 'ruins');
    var p = th.tile;
    burst(x, y, 18, [p.base, p.dark, p.light, C.steel], {
      speedMin: 26, speedMax: 150, lifeMin: 0.24, lifeMax: 0.72,
      gravity: 440, drag: 0.35, radius: 5, size: 2
    });
    burst(x, y, 10, [th.accent, C.amber, C.white], {
      speedMin: 30, speedMax: 125, lifeMin: 0.16, lifeMax: 0.42,
      gravity: 150, drag: 1.4, additive: true, radius: 4
    });
    for (var i = 0; i < 7; i++) {
      var a = rand() * Math.PI * 2;
      particle({
        x: x + range(-4, 4), y: y + range(-4, 4),
        vx: Math.cos(a) * range(18, 78), vy: Math.sin(a) * range(18, 70),
        life: range(0.3, 0.7), size: rand() > 0.5 ? 2 : 3,
        color: rand() > 0.5 ? p.base : p.dark, gravity: 460, drag: 0.2
      });
    }
    flash(th.accent, 0.07, 0.06);
  }

  function keyBurst(x, y) {
    burst(x, y, 14, [C.amber, C.white, '#c97a50'], {
      speedMin: 20, speedMax: 100, lifeMin: 0.3, lifeMax: 0.65,
      gravity: 100, drag: 1, additive: true, radius: 2
    });
    flash(C.amber, 0.16, 0.08);
  }

  function switchBurst(x, y, color) {
    burst(x, y, 12, [color, C.white, C.ice], {
      angle: -Math.PI / 2, spread: 1.1, speedMin: 30, speedMax: 110,
      lifeMin: 0.2, lifeMax: 0.5, gravity: 80, drag: 1.2, additive: true, radius: 2
    });
    flash(color, 0.10, 0.06);
  }

  function doorBurst(x, y) {
    burst(x, y, 22, [C.steel, C.amber, C.mist, C.ink], {
      speedMin: 20, speedMax: 130, lifeMin: 0.25, lifeMax: 0.7,
      gravity: 320, drag: 0.7, radius: 4
    });
    shake(2.2);
  }

  function portalBurst(x, y) {
    burst(x, y, 24, [C.cyan, C.white, C.ice], {
      speedMin: 20, speedMax: 150, lifeMin: 0.4, lifeMax: 0.9,
      drag: 1.7, additive: true, radius: 3
    });
    flash(C.cyan, 0.35, 0.2);
    shake(2);
  }

  function webHit(ax, ay, px, py, tx, ty) {
    burst(ax, ay, 12, [C.cyan, C.white, C.ice], {
      speedMin: 10, speedMax: 62, lifeMin: 0.18, lifeMax: 0.46,
      drag: 1.8, additive: true, radius: 3
    });
    for (var i = 0; i < 7; i++) {
      var t = (i + 1) / 8;
      particle({
        x: px + (ax - px) * t,
        y: py + (ay - py) * t,
        vx: range(-18, 18), vy: range(-12, 12),
        life: range(0.14, 0.3), size: 1, color: i % 2 ? C.cyan : C.white,
        additive: true, drag: 2.4
      });
    }
    flash(C.cyan, 0.06, 0.06);
  }

  function webSnap(x, y) {
    burst(x, y, 7, [C.ice, C.white, C.cyan], {
      speedMin: 12, speedMax: 54, lifeMin: 0.12, lifeMax: 0.28,
      gravity: 80, drag: 2.4, radius: 2
    });
  }

  // WEB edge mantle: blue/white grit at the gripping hands and a fuller puff
  // where the boots arrive on the platform top.
  function mantleGrip(x, y, dir) {
    burst(x, y, 6, [C.cyan, C.white, C.ice], {
      angle: dir > 0 ? -0.55 : Math.PI + 0.55, spread: 1.0,
      speedMin: 8, speedMax: 44, lifeMin: 0.10, lifeMax: 0.28,
      gravity: 70, drag: 2.4, radius: 2
    });
    particle({
      x: x, y: y, vx: -dir * 6, vy: -17, life: 0.22, size: 1,
      color: C.white, additive: true, drag: 1.6
    });
  }

  function mantleLand(x, y, dir) {
    burst(x, y, 10, [C.cyan, C.white, C.ice, C.mist], {
      angle: dir > 0 ? Math.PI : 0, spread: 2.6, speedMin: 14, speedMax: 68,
      lifeMin: 0.14, lifeMax: 0.36, gravity: 240, drag: 2.6, radius: 3
    });
    burst(x, y - 2, 4, [C.white, C.cyan], {
      angle: -Math.PI / 2, spread: 0.8, speedMin: 12, speedMax: 36,
      lifeMin: 0.10, lifeMax: 0.22, gravity: 60, drag: 2, additive: true, radius: 1
    });
  }

  function webMiss(x, y) {
    // Screen-space intent only; the ability layer draws the visible miss tick.
  }

  function blinkBurst(x0, y0, x1, y1) {
    burst(x0, y0, 10, [C.violet, C.white, C.ice], {
      speedMin: 12, speedMax: 70, lifeMin: 0.16, lifeMax: 0.4,
      drag: 2.2, additive: true, radius: 3
    });
    for (var i = 0; i <= 10; i++) {
      var t = i / 10;
      particle({
        x: x0 + (x1 - x0) * t,
        y: y0 + (y1 - y0) * t,
        vx: range(-16, 16), vy: range(-16, 16),
        life: range(0.14, 0.34), size: i % 3 === 0 ? 2 : 1,
        color: i % 2 ? C.violet : C.ice, additive: true, drag: 2
      });
    }
    burst(x1, y1, 12, [C.violet, C.white], {
      speedMin: 20, speedMax: 90, lifeMin: 0.18, lifeMax: 0.42,
      drag: 2, additive: true, radius: 3
    });
    flash(C.violet, 0.10, 0.08);
  }

  function pulseBurst(cx, cy, radius, hit) {
    var colors = hit ? [C.amber, C.white, '#ffe6a3'] : [C.ice, C.white, C.mist];
    for (var i = 0; i < 30; i++) {
      var a = (i / 30) * Math.PI * 2 + rand() * 0.12;
      var speed = radius / 0.4;
      particle({
        x: cx + Math.cos(a) * 6, y: cy + Math.sin(a) * 6,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 0.4, size: i % 5 === 0 ? 2 : 1,
        color: colors[i % colors.length], additive: true, drag: 1.6
      });
    }
    burst(cx, cy, 14, colors, {
      speedMin: 20, speedMax: 90, lifeMin: 0.2, lifeMax: 0.5,
      drag: 1.8, additive: true, radius: 4
    });
    flash(hit ? C.amber : C.ice, 0.07, 0.08);
  }

  function checkpointBurst(x, y) {
    burst(x, y, 14, [C.cyan, C.white], {
      speedMin: 10, speedMax: 70, lifeMin: 0.3, lifeMax: 0.7,
      additive: true, gravity: -30, drag: 1.2, radius: 2
    });
  }

  /* -------------------------------------------------------------- drawing */
  function drawBackground(ctx, camera, themeKey, t, opts) {
    ctxRef = ctx;
    opts = opts || {};
    // Re-read the theme in case the level changed without a full init.
    if (themeKey && themeKey !== themeId) {
      themeId = themeKey;
      theme = Sprites.getTheme(themeId);
    }
    var camX = camera ? camera.x : 0;
    var camY = camera ? camera.y : 0;

    drawSky(ctx, t);
    drawStars(ctx, t, camX);
    if (!opts.hideMoon) drawMoon(ctx, t, camX, camY);
    drawClouds(ctx, t, camX, camY);

    drawFarLayer(ctx, camX, camY, t);
    drawHorizonFog(ctx, t, camX);
    drawMidLayer(ctx, camX, camY, t);
    drawLowerFog(ctx, t, camX);
    drawNearLayer(ctx, camX, camY, t);
    drawMotes(ctx, t, camX);
  }

  function drawSky(ctx, t) {
    var bands = theme.sky;
    var bandH = Math.ceil(H / bands.length);
    for (var i = 0; i < bands.length; i++) {
      ctx.fillStyle = bands[i];
      var y = i * bandH;
      var h = i === bands.length - 1 ? H - y : bandH;
      ctx.fillRect(0, y, W, h);
    }
    // Stepped dither seams between bands.
    for (var b = 1; b < bands.length; b++) {
      var by = b * bandH;
      var prev = bands[b - 1];
      var cur = bands[b];
      for (var x = 0; x < W; x += 2) {
        ctx.fillStyle = ((x / 2 + b * 3) % 3 === 0) ? prev : cur;
        ctx.fillRect(x, by - 1, 1, 1);
      }
      ctx.fillStyle = cur;
      for (var x2 = 0; x2 < W; x2 += 16) {
        if ((x2 / 16 + b) % 2 === 0) ctx.fillRect(x2, by, 8, 1);
      }
    }

    // Low sun/moon horizon glow band (hard bands, not a smooth gradient).
    if (themeId === 'sky' || themeId === 'finale' || themeId === 'ruins' || themeId === 'keystone') {
      var glow = Sprites.hexToRgba(theme.accent, 0.08);
      ctx.fillStyle = glow;
      ctx.fillRect(0, Math.round(H * 0.48), W, Math.round(H * 0.18));
      ctx.fillStyle = Sprites.hexToRgba(theme.accent, 0.05);
      ctx.fillRect(0, Math.round(H * 0.55), W, Math.round(H * 0.08));
    }
  }

  function drawStars(ctx, t, camX) {
    if (!theme.star) return;
    var ox = -(camX * 0.02) % W;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = Math.round(s.x + ox);
      if (x < -2) x += W;
      var tw = 0.55 + 0.45 * Math.sin(t * 1.3 + s.phase);
      ctx.fillStyle = Sprites.hexToRgba(theme.star, s.bright * tw);
      ctx.fillRect(x, s.y, s.size, s.size);
      if (s.size === 2) {
        ctx.fillStyle = Sprites.hexToRgba(theme.star, s.bright * tw * 0.4);
        ctx.fillRect(x - 2, s.y + 1, 1, 1);
        ctx.fillRect(x + 3, s.y + 1, 1, 1);
      }
    }
  }

  function drawMoon(ctx, t, camX, camY) {
    var m = theme.moon;
    if (!m) return;
    var cx = Math.round(m.x - (camX * 0.015) % 40);
    var cy = Math.round(m.y - camY * 0.03);
    var r = m.r;

    var grd = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.8);
    grd.addColorStop(0, Sprites.hexToRgba(m.core, 0.14));
    grd.addColorStop(0.5, Sprites.hexToRgba(m.halo, 0.06));
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(cx - r * 3, cy - r * 3, r * 6, r * 6);

    // Hard pixel disc with 3 tone bands.
    for (var i = -r; i <= r; i++) {
      var w = Math.floor(Math.sqrt(Math.max(0, r * r - i * i)));
      var col = m.core;
      if (i > r * 0.24) col = Sprites.mix(m.core, m.halo, 0.28);
      if (i > r * 0.62) col = Sprites.mix(m.core, m.halo, 0.48);
      ctx.fillStyle = col;
      ctx.fillRect(cx - w, cy + i, w * 2, 1);
    }
    // crater bands / pixel notches
    if (r > 16) {
      ctx.fillStyle = Sprites.hexToRgba(C.ink, 0.13);
      ctx.fillRect(cx - 5, cy - 4, 7, 1);
      ctx.fillRect(cx - 1, cy + 3, 4, 1);
      ctx.fillRect(cx + 4, cy + 8, 3, 1);
      ctx.fillStyle = Sprites.hexToRgba(C.white, 0.35);
      ctx.fillRect(cx - 7, cy - 7, 3, 1);
    }
    if (themeId === 'walls') {
      // thin halo ring
      ctx.fillStyle = Sprites.hexToRgba(m.core, 0.16);
      ctx.fillRect(cx - r - 5, cy, r * 2 + 10, 1);
    }
  }

  function drawClouds(ctx, t, camX, camY) {
    var ids = { sky: true, finale: true, depths: true, walls: true };
    if (!ids[themeId]) return;
    var baseY = themeId === 'depths' ? 168 : 104;
    var color = Sprites.hexToRgba(theme.mid, 0.42);
    var color2 = Sprites.hexToRgba(theme.far, 0.35);
    for (var i = 0; i < 4; i++) {
      var speed = 2 + i * 1.3;
      var x = ((i * 157 + t * speed - camX * 0.04) % (W + 140)) - 70;
      var y = baseY + (i * 19) % 34;
      drawCloud(ctx, x, y, 32 + (i % 3) * 17, color, color2);
    }
  }

  function drawCloud(ctx, x, y, w, color, color2) {
    x = Math.round(x);
    y = Math.round(y);
    var h = Math.round(w * 0.24);
    ctx.fillStyle = color;
    ctx.fillRect(x + Math.round(w * 0.15), y, Math.round(w * 0.42), Math.max(2, Math.round(h * 0.4)));
    ctx.fillRect(x, y + Math.round(h * 0.35), w, Math.round(h * 0.35));
    ctx.fillRect(x + Math.round(w * 0.6), y + Math.round(h * 0.15), Math.round(w * 0.28), Math.round(h * 0.5));
    ctx.fillStyle = color2;
    ctx.fillRect(x + 2, y + Math.round(h * 0.55), w - 4, Math.round(h * 0.3));
    ctx.fillRect(x + Math.round(w * 0.3), y + Math.round(h * 0.7), Math.round(w * 0.4), 1);
  }

  function layerBase(factor, camX, camY, yBase) {
    return {
      ox: camX * factor,
      oy: camY * factor,
      yBase: yBase
    };
  }

  function drawFarLayer(ctx, camX, camY, t) {
    var factor = 0.08;
    var base = H * 0.63;
    var ox = camX * factor;
    var oy = camY * factor * 0.5;
    var segW = 44;
    var start = Math.floor(ox / segW) * segW;
    var off = ox - start;
    var col = theme.far;
    var deep = Sprites.mix(theme.far, theme.near, 0.4);
    var rim = Sprites.hexToRgba(theme.rim, 0.32);

    if (themeId === 'cave') {
      drawCaveFar(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'sky') {
      drawSkyFar(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'depths') {
      drawDepthsFar(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'keystone') {
      drawKeystoneFar(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'locks') {
      drawLocksFar(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'finale') {
      drawFinaleFar(ctx, camX, camY, t);
      return;
    }

    // Rolling broken skyline, drawn in stepped columns.
    var hidden = base - oy;
    for (var i = -2; i < 14; i++) {
      var key = start / segW + i;
      var x = Math.round(i * segW - off);
      var h = Math.round(34 + Sprites.hash(key, 3, seed) * 62);
      var peak = Math.round(hidden - h);
      ctx.fillStyle = col;
      for (var c = 0; c < segW; c += 4) {
        var hh = h + Math.round(Math.sin((c / segW) * Math.PI) * 10) + (Sprites.hash(key * 3 + c, 8, seed) > 0.8 ? 8 : 0);
        ctx.fillRect(x + c, Math.round(hidden - hh), 4, hh + 30);
      }
      // occasional far tower
      if (Sprites.hash(key, 7, seed) > 0.64) {
        var tw = 8 + Math.round(Sprites.hash(key, 10, seed) * 9);
        var th = 42 + Math.round(Sprites.hash(key, 12, seed) * 55);
        var tx = x + Math.round(segW * 0.35);
        ctx.fillStyle = col;
        ctx.fillRect(tx, Math.round(hidden - th), tw, th + 20);
        ctx.fillRect(tx - 2, Math.round(hidden - th), tw + 4, 3);
        ctx.fillStyle = rim;
        ctx.fillRect(tx, Math.round(hidden - th), 1, th);
      }
      // top rim
      ctx.fillStyle = rim;
      for (var r = 0; r < segW; r += 4) {
        var rh = h + Math.round(Math.sin((r / segW) * Math.PI) * 10);
        ctx.fillRect(x + r, Math.round(hidden - rh), 4, 1);
      }
    }
    ctx.fillStyle = deep;
    ctx.fillRect(0, Math.round(hidden + 8), W, 40);
  }

  function drawCaveFar(ctx, camX, camY, t) {
    var ox = camX * 0.06;
    var oy = camY * 0.05;
    var col = theme.far;
    var rim = Sprites.hexToRgba(theme.rim, 0.25);
    // ceiling + stalactites
    ctx.fillStyle = col;
    ctx.fillRect(0, 0, W, 38);
    for (var i = -2; i < 14; i++) {
      var key = Math.floor(ox / 52) + i;
      var x = i * 52 - (ox % 52);
      var w = 8 + Math.round(Sprites.hash(key, 4, seed) * 18);
      var h = 18 + Math.round(Sprites.hash(key, 7, seed) * 46);
      ctx.fillStyle = col;
      for (var r = 0; r < h; r += 4) {
        var ww = Math.max(2, w - Math.floor(r * 0.7));
        ctx.fillRect(x + (w - ww) / 2, 30 + r - oy * 0.3, ww, 4);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(x + w / 2, 30, 1, 2);
    }
    // distant rock mounds
    ctx.fillStyle = Sprites.mix(col, theme.near, 0.4);
    for (var j = -1; j < 12; j++) {
      var bx = j * 64 - (ox % 64);
      var bh = 40 + Math.round(Sprites.hash(j, 3, seed) * 40);
      ctx.fillRect(bx, H - 50 - bh + oy * 0.1, 64, bh + 40);
      ctx.fillRect(bx + 12, H - 58 - bh + oy * 0.1, 36, 8);
    }
  }

  function drawSkyFar(ctx, camX, camY, t) {
    var ox = camX * 0.08;
    var oy = camY * 0.05;
    var col = theme.far;
    var rim = Sprites.hexToRgba(theme.rim, 0.3);
    for (var i = -1; i < 8; i++) {
      var key = Math.floor(ox / 110) + i;
      var x = i * 110 - (ox % 110);
      var y = 122 + Math.round(Sprites.hash(key, 2, seed) * 44) - oy * 0.4;
      var w = 52 + Math.round(Sprites.hash(key, 5, seed) * 38);
      // floating island: stepped rock underside
      ctx.fillStyle = col;
      ctx.fillRect(x + 8, y, w, 8);
      ctx.fillRect(x + 2, y + 8, w + 6, 6);
      for (var r = 0; r < 18; r += 3) {
        var ww = Math.max(6, w - r * 4);
        ctx.fillRect(x + (w - ww) / 2 + 4, y + 14 + r, ww, 3);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(x + 8, y - 1, w - 8, 1);
      // small broken ruin on top
      var th = 10 + Math.round(Sprites.hash(key, 9, seed) * 16);
      ctx.fillStyle = theme.mid;
      ctx.fillRect(x + w * 0.25, y - th, 7, th);
      ctx.fillRect(x + w * 0.55, y - th + 6, 5, th - 6);
      ctx.fillStyle = Sprites.hexToRgba(theme.window, 0.6);
      ctx.fillRect(x + w * 0.28, y - th + 3, 1, 2);
    }
  }

  function drawDepthsFar(ctx, camX, camY, t) {
    var ox = camX * 0.07;
    var oy = camY * 0.04;
    var col = theme.far;
    var deep = Sprites.mix(col, theme.near, 0.44);
    var rim = Sprites.hexToRgba(theme.rim, 0.30);
    var base = H * 0.72 - oy * 0.4;
    var segW = 96;
    var start = Math.floor(ox / segW);
    var off = ox - start * segW;
    for (var i = -1; i < 9; i++) {
      var key = start + i;
      var x = i * segW - off;
      var h = 44 + Sprites.hash(key, 4, seed) * 54;
      var top = base - h;
      if (Sprites.hash(key, 9, seed) > 0.45) {
        // Cistern tank: stepped crown, riveted ribs and a waterline.
        box(ctx, x + 10, top, 46, h + 26, col);
        box(ctx, x + 5, top - 5, 56, 6, col);
        box(ctx, x + 8, top - 9, 20, 4, col);
        box(ctx, x + 16, top + 8, 6, h + 10, deep);
        box(ctx, x + 48, top + 6, 3, h + 12, deep);
        box(ctx, x + 5, top - 5, 56, 1, rim);
        box(ctx, x + 10, top, 1, h, rim);
        box(ctx, x + 12, base - 9, 42, 2, Sprites.hexToRgba(theme.accent, 0.10));
        box(ctx, x + 56, top + 18, 10, 2, deep);
        box(ctx, x + 64, top + 12, 2, 10, deep);
      } else {
        // Broken aqueduct: piers, a circular sluice ring and a beam.
        box(ctx, x + 8, top + 14, 16, h + 12, col);
        box(ctx, x + 72, top + 4, 14, h + 22, col);
        box(ctx, x + 4, top + 8, 24, 5, col);
        box(ctx, x + 68, top - 2, 22, 5, col);
        box(ctx, x + 8, top + 14, 1, h + 4, rim);
        box(ctx, x + 72, top + 4, 1, h + 8, rim);
        drawRing(ctx, x + 49, top + 34, 28, 22, 4, col);
        drawRing(ctx, x + 49, top + 34, 28, 22, 1, Sprites.hexToRgba(theme.rim, 0.22));
        box(ctx, x + 47, top + 56, 5, Math.max(0, base - top - 56), col);
        box(ctx, x + 24, top + 64, 48, 3, deep);
        box(ctx, x + 24, top + 64, 48, 1, Sprites.hexToRgba(theme.rim, 0.16));
      }
      if (Sprites.hash(key, 13, seed) > 0.55) {
        box(ctx, x + 16, base + 6, 62, 2, Sprites.hexToRgba(theme.accent, 0.07));
      }
    }
  }

  function drawKeystoneFar(ctx, camX, camY, t) {
    var ox = camX * 0.07;
    var oy = camY * 0.04;
    var col = theme.far;
    var deep = Sprites.mix(col, theme.near, 0.4);
    var rim = Sprites.hexToRgba(theme.rim, 0.28);
    var base = H * 0.73 - oy * 0.4;
    var segW = 88;
    var start = Math.floor(ox / segW);
    var off = ox - start * segW;
    for (var i = -1; i < 9; i++) {
      var key = start + i;
      var x = i * segW - off;
      var h = 54 + Sprites.hash(key, 5, seed) * 68;
      var top = base - h;
      // Furnace stack with a stepped crown and side pipework.
      box(ctx, x + 18, top, 34, h + 26, col);
      box(ctx, x + 12, top - 5, 46, 6, col);
      box(ctx, x + 22, top - 11, 26, 7, col);
      box(ctx, x + 18, top, 2, h + 10, rim);
      box(ctx, x + 12, top - 5, 46, 1, rim);
      box(ctx, x + 52, top + 30, 6, 3, deep);
      box(ctx, x + 56, top + 18, 2, 15, deep);
      for (var v = 0; v < 3; v++) {
        box(ctx, x + 28, top + 24 + v * 20, 14, 2, Sprites.hexToRgba(theme.accent, 0.10));
      }
      if (Sprites.hash(key, 8, seed) > 0.42) {
        box(ctx, x - 4, top + 54, 96, 2, Sprites.hexToRgba(theme.rim, 0.13));
        box(ctx, x + 22, top + 56, 2, 10, deep);
        box(ctx, x + 72, top + 56, 2, 10, deep);
      }
      if (Sprites.hash(key, 11, seed) > 0.58) {
        box(ctx, x + 50, top + 66, 38, 3, deep);
        box(ctx, x + 86, top + 60, 2, 9, deep);
      }
      if (Sprites.hash(key, 12, seed) > 0.66) {
        box(ctx, x + 14, top - 15, 9, 4, col);
        box(ctx, x + 26, top - 18, 5, 3, col);
      }
    }
  }

  function drawLocksFar(ctx, camX, camY, t) {
    var ox = camX * 0.07;
    var oy = camY * 0.04;
    var col = theme.far;
    var rim = Sprites.hexToRgba(theme.rim, 0.3);
    for (var i = -1; i < 9; i++) {
      var key = Math.floor(ox / 96) + i;
      var x = i * 96 - (ox % 96);
      var h = 74 + Math.round(Sprites.hash(key, 4, seed) * 62);
      ctx.fillStyle = col;
      ctx.fillRect(x + 10, 162 - h - oy * 0.4, 58, h + 30);
      ctx.fillRect(x + 4, 162 - h - oy * 0.4, 70, 7);
      ctx.fillRect(x + 22, 162 - h - 24 - oy * 0.4, 34, 24);
      ctx.fillStyle = rim;
      ctx.fillRect(x + 10, 162 - h - oy * 0.4, 1, h);
      // circular vault lock
      var cx = x + 39, cy = 162 - h + 14 - oy * 0.4;
      for (var rr = 0; rr < 10; rr++) {
        var w = Math.round(Math.sqrt(Math.max(0, 100 - (rr - 8) * (rr - 8))));
        ctx.fillStyle = col;
        ctx.fillRect(cx - w, cy + rr - 8, w * 2, 1);
      }
      ctx.fillStyle = Sprites.hexToRgba(theme.window, 0.55);
      ctx.fillRect(cx - 1, cy - 1, 2, 3);
      ctx.fillRect(cx - 3, cy + 3, 6, 1);
      if (Sprites.hash(key, 11, seed) > 0.52) {
        var walkY = 162 - h + 38;
        ctx.fillStyle = Sprites.hexToRgba(theme.rim, 0.12);
        ctx.fillRect(x + 6, walkY, 82, 2);
        ctx.fillRect(x + 8, walkY + 2, 1, 7);
        ctx.fillRect(x + 84, walkY + 2, 1, 7);
        for (var ch = 0; ch < 4; ch++) {
          ctx.fillRect(x + 20 + ch * 16, walkY + 5 + ch * 2, 1, 4);
        }
      }
    }
  }

  function drawFinaleFar(ctx, camX, camY, t) {
    var ox = camX * 0.08;
    var oy = camY * 0.05;
    var col = theme.far;
    var rim = Sprites.hexToRgba(theme.rim, 0.34);
    for (var i = -1; i < 10; i++) {
      var key = Math.floor(ox / 76) + i;
      var x = i * 76 - (ox % 76);
      var h = 55 + Math.round(Sprites.hash(key, 3, seed) * 90);
      var base = H * 0.78 - oy * 0.4;
      ctx.fillStyle = col;
      ctx.fillRect(x + 14, base - h, 36, h + 24);
      // stepped crystal peak
      for (var r = 0; r < 24; r += 4) {
        var w = 36 - Math.floor(r * 1.1);
        ctx.fillRect(x + 14 + (36 - w) / 2, base - h - r, Math.max(2, w), 4);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(x + 32, base - h, 1, 14);
      ctx.fillRect(x + 26, base - h + 12, 7, 1);
    }
    // Huge broken rings float behind the final crystals, giving the skyline
    // a layered silhouette instead of only repeated spires.
    for (var q = 0; q < 2; q++) {
      var rx = 88 + q * 252 - (ox * 0.35) % 48;
      var ry = 104 + q * 33 - oy * 0.4;
      drawRing(ctx, rx, ry, 25 + q * 5, 37 + q * 5, 2, Sprites.hexToRgba(theme.rim, 0.10));
      drawRing(ctx, rx, ry, 17 + q * 3, 27 + q * 3, 1, Sprites.hexToRgba(theme.accent, 0.07));
    }
  }

  function drawMidLayer(ctx, camX, camY, t) {
    var factor = 0.26;
    var ox = camX * factor;
    var oy = camY * factor * 0.55;
    var base = H * 0.82;
    var segW = 84;
    var start = Math.floor(ox / segW) * segW;
    var off = ox - start;
    var col = theme.mid;
    var rim = Sprites.hexToRgba(theme.rim, 0.42);
    var deep = Sprites.mix(theme.mid, theme.near, 0.4);

    if (themeId === 'cave') {
      drawCaveMid(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'sky') {
      drawSkyMid(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'depths') {
      drawDepthsMid(ctx, camX, camY, t);
      return;
    }
    if (themeId === 'keystone') {
      drawKeystoneMid(ctx, camX, camY, t);
      return;
    }

    for (var i = -2; i < 9; i++) {
      var key = start / segW + i;
      var x = Math.round(i * segW - off);
      var h = 44 + Math.round(Sprites.hash(key, 18, seed) * 82);
      var y = Math.round(base - h - oy);
      var w = 23 + Math.round(Sprites.hash(key, 21, seed) * 26);
      var tx = x + Math.round((segW - w) / 2);

      ctx.fillStyle = col;
      ctx.fillRect(tx, y, w, h + 30);
      // broken hump/roof
      ctx.fillRect(tx + 3, y - 4, w - 8, 4);
      ctx.fillRect(tx + 8, y - 8, w - 18, 4);
      if (Sprites.hash(key, 25, seed) > 0.5) {
        ctx.fillRect(tx - 4, y + 8, 4, 6);
      } else {
        ctx.fillRect(tx + w, y + 12, 5, 4);
      }
      // dark inner band
      ctx.fillStyle = deep;
      ctx.fillRect(tx + 5, y + 12, w - 10, h + 18);
      ctx.fillStyle = col;
      ctx.fillRect(tx + 5, y + 12, 2, h + 18);
      ctx.fillRect(tx + w - 7, y + 12, 2, h + 18);
      // windows
      var winColor = theme.window;
      var rows = 2 + Math.floor(h / 30);
      for (var r = 0; r < rows; r++) {
        var wy = y + 18 + r * 16;
        if (wy > base - 12) break;
        for (var c = 0; c < 2; c++) {
          if (Sprites.hash(key * 7 + r, c, seed) > 0.43) {
            var wx = tx + 10 + c * 11;
            var flick = 0.5 + 0.35 * Math.sin(t * 2 + r + key);
            ctx.fillStyle = Sprites.hexToRgba(winColor, 0.25 + flick * 0.55);
            ctx.fillRect(wx, wy, 3, 4);
            ctx.fillStyle = Sprites.hexToRgba(winColor, 0.12);
            ctx.fillRect(wx - 1, wy - 1, 5, 6);
          }
        }
      }
      ctx.fillStyle = rim;
      ctx.fillRect(tx, y, 1, h + 20);
      ctx.fillRect(tx + 3, y - 4, w - 8, 1);
      if (themeId === 'locks') {
        ctx.fillStyle = Sprites.hexToRgba(theme.accent, 0.3);
        ctx.fillRect(tx + w - 5, y + 20, 1, Math.min(30, h - 16));
      }
      if (themeId === 'walls') {
        ctx.fillStyle = Sprites.hexToRgba(theme.rim, 0.22);
        ctx.fillRect(tx + 3, y - 4, w - 8, 1);
      }
    }
    ctx.fillStyle = deep;
    ctx.fillRect(0, Math.round(base - oy + 12), W, 34);
  }

  function drawDepthsMid(ctx, camX, camY, t) {
    var ox = camX * 0.24;
    var oy = camY * 0.22;
    var base = H * 0.86;
    var col = theme.mid;
    var deep = Sprites.mix(theme.mid, theme.near, 0.42);
    var rim = Sprites.hexToRgba(theme.rim, 0.32);
    var segW = 76;
    var start = Math.floor(ox / segW);
    var off = ox - start * segW;
    for (var i = -2; i < 11; i++) {
      var key = start + i;
      var x = i * segW - off;
      if (Sprites.hash(key, 3, seed) < 0.18) continue;
      var h = 64 + Sprites.hash(key, 6, seed) * 82;
      var top = base - h - oy * 0.4;
      // Riveted cistern tank with a broken crown and water glints.
      box(ctx, x + 8, top, 44, h + 20, col);
      box(ctx, x + 4, top - 4, 52, 5, col);
      box(ctx, x + 10, top + 6, 6, h + 8, deep);
      box(ctx, x + 48, top + 8, 2, h + 4, deep);
      for (var b = 0; b < 4; b++) box(ctx, x + 8, top + 24 + b * 18, 44, 2, deep);
      box(ctx, x + 4, top - 4, 52, 1, rim);
      box(ctx, x + 8, top, 1, h + 4, rim);
      box(ctx, x + 14, base - 22, 32, 2, Sprites.hexToRgba(theme.accent, 0.12));
      if (Sprites.hash(key, 10, seed) > 0.58) {
        box(ctx, x + 14, top - 11, 12, 5, col);
        box(ctx, x + 31, top - 8, 7, 3, col);
      }
      if (Sprites.hash(key, 12, seed) > 0.66) {
        box(ctx, x + 54, top + 18, 2, 32, deep);
        box(ctx, x + 54, top + 18, 9, 2, deep);
      }
    }
  }

  function drawKeystoneMid(ctx, camX, camY, t) {
    var ox = camX * 0.24;
    var oy = camY * 0.22;
    var base = H * 0.86;
    var col = theme.mid;
    var deep = Sprites.mix(theme.mid, theme.near, 0.42);
    var rim = Sprites.hexToRgba(theme.rim, 0.34);
    var segW = 86;
    var start = Math.floor(ox / segW);
    var off = ox - start * segW;
    for (var i = -2; i < 10; i++) {
      var key = start + i;
      var x = i * segW - off;
      var h = 70 + Sprites.hash(key, 7, seed) * 86;
      var top = base - h - oy * 0.4;
      // Brick furnace stack with catwalks, ember vents and pipe runs.
      box(ctx, x + 18, top, 34, h + 20, col);
      box(ctx, x + 12, top - 4, 46, 5, col);
      box(ctx, x + 24, top - 10, 22, 6, col);
      box(ctx, x + 18, top, 2, h + 6, rim);
      box(ctx, x + 12, top - 4, 46, 1, rim);
      for (var v = 0; v < 3; v++) {
        box(ctx, x + 28, top + 18 + v * 22, 12, 3, Sprites.hexToRgba(theme.accent, 0.13));
      }
      if (Sprites.hash(key, 9, seed) > 0.38) {
        box(ctx, x - 2, top + 30, 90, 2, deep);
        box(ctx, x + 12, top + 32, 2, 9, deep);
        box(ctx, x + 78, top + 32, 2, 9, deep);
      }
      if (Sprites.hash(key, 11, seed) > 0.52) {
        box(ctx, x + 50, top + 48, 34, 3, deep);
        box(ctx, x + 82, top + 38, 2, 13, deep);
        box(ctx, x + 84, top + 38, 6, 2, deep);
      }
      if (Sprites.hash(key, 13, seed) > 0.64) {
        box(ctx, x + 14, top - 15, 10, 5, col);
        box(ctx, x + 28, top - 18, 6, 4, col);
      }
    }
  }

  function drawCaveMid(ctx, camX, camY, t) {
    var ox = camX * 0.22;
    var oy = camY * 0.22;
    var col = theme.mid;
    var rim = Sprites.hexToRgba(theme.rim, 0.35);
    for (var i = -2; i < 12; i++) {
      var key = Math.floor(ox / 48) + i;
      var x = i * 48 - (ox % 48);
      var h = 50 + Math.round(Sprites.hash(key, 6, seed) * 80);
      var top = H * 0.86 - h - oy * 0.4;
      ctx.fillStyle = col;
      ctx.fillRect(x + 8, top, 26, h);
      ctx.fillRect(x + 2, top + 6, 38, 9);
      // glowing shelf
      if (Sprites.hash(key, 8, seed) > 0.5) {
        ctx.fillStyle = Sprites.hexToRgba(theme.accent, 0.35);
        ctx.fillRect(x + 10, top + 7, 20, 1);
        ctx.fillStyle = Sprites.hexToRgba(theme.accent, 0.14);
        ctx.fillRect(x + 4, top + 8, 32, 6);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(x + 8, top, 1, h);
    }
    // floor mist
    ctx.fillStyle = Sprites.hexToRgba(theme.fog, 0.18);
    ctx.fillRect(0, Math.round(H * 0.84), W, 40);
  }

  function drawSkyMid(ctx, camX, camY, t) {
    var ox = camX * 0.24;
    var oy = camY * 0.22;
    var col = theme.mid;
    var rim = Sprites.hexToRgba(theme.rim, 0.38);
    for (var i = -1; i < 9; i++) {
      var key = Math.floor(ox / 98) + i;
      var x = i * 98 - (ox % 98);
      var y = 146 + Math.round(Sprites.hash(key, 4, seed) * 38) - oy * 0.55;
      var w = 30 + Math.round(Sprites.hash(key, 7, seed) * 28);
      ctx.fillStyle = col;
      ctx.fillRect(x + 4, y, w, 7);
      ctx.fillRect(x, y + 7, w + 8, 5);
      for (var r = 0; r < 12; r += 3) {
        ctx.fillRect(x + 6 + r, y + 12 + r, Math.max(4, w - r * 2), 3);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(x + 4, y - 1, w - 3, 1);
      // broken arch
      ctx.fillStyle = theme.near;
      ctx.fillRect(x + 12, y - 14, 4, 14);
      ctx.fillRect(x + w - 14, y - 10, 4, 10);
    }
  }

  function drawNearLayer(ctx, camX, camY, t) {
    var factor = 0.48;
    var ox = camX * factor;
    var oy = camY * factor * 0.25;
    var note = 30;
    var col = Sprites.hexToRgba(theme.near, 0.88);
    var rim = Sprites.hexToRgba(theme.rim, 0.2);

    if (themeId === 'cave' || themeId === 'depths') {
      // foreground stalagmites at the bottom edge
      for (var i = -1; i < 10; i++) {
        var key = Math.floor(ox / 68) + i;
        var x = i * 68 - (ox % 68);
        var h = 14 + Math.round(Sprites.hash(key, 4, seed) * 34);
        ctx.fillStyle = col;
        for (var r = 0; r < h; r += 3) {
          var w = Math.max(3, 22 - r);
          ctx.fillRect(x + 12 + (22 - w) / 2, H - h + r, w, 3);
        }
        ctx.fillStyle = rim;
        ctx.fillRect(x + 22, H - h, 1, 2);
      }
      return;
    }

    // Ruined columns close to the camera, mostly at the edges.
    for (var j = -1; j < 8; j++) {
      var k = Math.floor(ox / 180) + j;
      var x2 = j * 180 - (ox % 180);
      if (x2 < -40 || x2 > W + 40) continue;
      var h2 = 40 + Math.round(Sprites.hash(k, 4, seed) * 60);
      var w2 = 14 + Math.round(Sprites.hash(k, 8, seed) * 8);
      var y2 = H - note - h2 - oy * 0.4;
      ctx.fillStyle = col;
      ctx.fillRect(x2, y2, w2, h2 + 20);
      ctx.fillRect(x2 - 4, y2 - 4, w2 + 8, 5);
      ctx.fillRect(x2 - 2, y2 + h2 - 6, w2 + 4, 5);
      ctx.fillStyle = Sprites.hexToRgba(theme.near, 0.45);
      ctx.fillRect(x2 + w2 - 3, y2, 2, h2);
      ctx.fillStyle = rim;
      ctx.fillRect(x2 - 4, y2 - 4, w2 + 8, 1);
      // vines
      if (Sprites.hash(k, 10, seed) > 0.55) {
        ctx.fillStyle = Sprites.hexToRgba(theme.accent, 0.18);
        for (var v = 0; v < 14; v++) ctx.fillRect(x2 + 3 + (v % 2), y2 + 4 + v, 1, 1);
      }
    }
  }

  function drawHorizonFog(ctx, t, camX) {
    var y = Math.round(H * 0.54);
    var color = theme.fog;
    ctx.fillStyle = Sprites.hexToRgba(color, 0.10);
    ctx.fillRect(0, y, W, 22);
    for (var x = 0; x < W; x += 4) {
      var d = (x + Math.floor(t * 3) + Math.floor(camX * 0.02)) % 16;
      if (d < 6) {
        ctx.fillStyle = Sprites.hexToRgba(color, 0.16);
        ctx.fillRect(x, y - 1, 1, 1);
      }
    }
  }

  function drawLowerFog(ctx, t, camX) {
    var y = Math.round(H * 0.79);
    var color = theme.fog;
    ctx.fillStyle = Sprites.hexToRgba(color, 0.16);
    ctx.fillRect(0, y, W, H - y);
    var shift = Math.floor(t * 5 + camX * 0.03);
    for (var row = 0; row < 4; row++) {
      for (var x = -4; x < W; x += 8) {
        if (((x / 4) + row + shift) % 3 === 0) {
          ctx.fillStyle = Sprites.hexToRgba(color, 0.12);
          ctx.fillRect(x + (row % 2) * 4, y - row - 1, 3, 1);
        }
      }
    }
    ctx.fillStyle = Sprites.hexToRgba(color, 0.08);
    ctx.fillRect(0, y + 26, W, 2);
  }

  function drawMotes(ctx, t, camX) {
    var kind = theme.ambient || 'ash';
    var color = theme.dust || theme.accent;
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      var a = m.alpha * (0.55 + 0.45 * Math.sin(t * 1.5 + m.phase));
      if (kind === 'spark' || kind === 'ember' || kind === 'bubble') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = Sprites.hexToRgba(color, a * 0.8);
        ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
        ctx.restore();
      } else {
        ctx.fillStyle = Sprites.hexToRgba(color, a * 0.55);
        ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
      }
    }
    // theme-specific dense specks
    if (kind === 'snow') {
      for (var s = 0; s < 18; s++) {
        var sx = ((s * 73 + t * 11) % (W + 20)) - 10;
        var sy = (s * 41 + t * 19) % H;
        ctx.fillStyle = Sprites.hexToRgba(color, 0.22);
        ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
      }
    } else if (kind === 'spore') {
      for (var sp = 0; sp < 10; sp++) {
        var px = ((sp * 53 + Math.sin(t * 0.5 + sp) * 20) % W);
        var py = (sp * 37 + t * 4) % H;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = Sprites.hexToRgba(theme.accent, 0.12);
        ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
        ctx.restore();
      }
    }
  }

  function drawAfterimages(ctx, camera) {
    for (var i = 0; i < afterimages.length; i++) {
      var im = afterimages[i];
      var alpha = (im.life / im.max) * 0.34;
      Sprites.drawPlayer(ctx, im.frame, im.x - camera.x, im.y - camera.y, im.facing, {
        silhouette: im.color, alpha: alpha, stretch: im.stretch
      });
    }
  }

  function drawAirBursts(ctx, camera) {
    var camX = camera.x, camY = camera.y;
    for (var i = 0; i < airBursts.length; i++) {
      var b = airBursts[i];
      var u = 1 - b.life / b.max;
      var a = Math.max(0, b.life / b.max);
      var sx = Math.round(b.x - camX);
      var sy = Math.round(b.y - camY);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Speed streaks fall behind the rise rather than wrapping the courier.
      ctx.fillStyle = Sprites.hexToRgba(C.azure, a * 0.72);
      var offs = [-5, -2, 2, 5];
      for (var k = 0; k < offs.length; k++) {
        var len = 5 + (k % 2) * 3 + Math.round(u * 5);
        ctx.fillRect(sx + offs[k], sy + 5 + (k % 2) * 2, 1, len);
      }
      ctx.fillStyle = Sprites.hexToRgba(C.white, a * 0.5);
      ctx.fillRect(sx - 1, sy + 4, 1, 4);
      ctx.fillRect(sx + 2, sy + 6, 1, 3);
      // A narrow vertical ring reads as a dash burst without hiding the body.
      drawRing(ctx, sx, sy, 3 + u * 11, 4 + u * 19, 1, Sprites.hexToRgba(C.azure, a * 0.62));
      drawRing(ctx, sx, sy, 2 + u * 6, 3 + u * 12, 1, Sprites.hexToRgba(C.white, a * 0.24));
      ctx.restore();
    }
  }

  function drawParticles(ctx, camera) {
    drawAirBursts(ctx, camera);
    var camX = camera.x, camY = camera.y;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var a = Math.max(0, Math.min(1, p.life / p.max));
      var x = Math.round(p.x - camX);
      var y = Math.round(p.y - camY);
      if (x < -8 || x > W + 8 || y < -8 || y > H + 8) continue;
      ctx.globalAlpha = a;
      if (p.additive) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, p.size, p.size);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* Vignette and scanlines are world/backdrop treatment. They must run
     before the HUD and menus so bitmap text stays crisp. */
  function drawWorldPost(ctx, scanlines) {
    if (!vignetteGradient) {
      vignetteGradient = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, W * 0.62);
      vignetteGradient.addColorStop(0, 'rgba(0,0,0,0)');
      vignetteGradient.addColorStop(0.72, 'rgba(0,0,0,0.10)');
      vignetteGradient.addColorStop(1, 'rgba(0,0,0,0.36)');
    }
    ctx.fillStyle = vignetteGradient;
    ctx.fillRect(0, 0, W, H);

    if (scanlines) {
      ctx.fillStyle = 'rgba(6,8,15,0.10)';
      for (var y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
      ctx.fillStyle = 'rgba(234,243,255,0.015)';
      for (var y2 = 1; y2 < H; y2 += 3) ctx.fillRect(0, y2, W, 1);
    }
  }

  /* Impact/death flash sits above the world but below the UI. */
  function drawFlash(ctx) {
    if (!flashState) return;
    var fa = Math.max(0, flashState.time / flashState.dur) * flashState.alpha;
    ctx.fillStyle = Sprites.hexToRgba(flashState.color, fa);
    ctx.fillRect(0, 0, W, H);
  }

  function drawOverlayGlow(ctx, cx, cy, radius, color, alpha) {
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, Sprites.hexToRgba(color, alpha));
    g.addColorStop(1, Sprites.hexToRgba(color, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  window.FX = {
    init: init,
    update: update,
    drawBackground: drawBackground,
    drawAfterimages: drawAfterimages,
    drawParticles: drawParticles,
    drawWorldPost: drawWorldPost,
    drawFlash: drawFlash,
    drawOverlayGlow: drawOverlayGlow,
    shake: shake,
    setShakeEnabled: function (v) { shakeEnabled = !!v; if (!v) shakeAmount = 0; },
    hitstop: hitstop,
    flash: flash,
    getShakeOffset: getShakeOffset,
    getHitstop: function () { return hitstopTime; },
    setHitstop: function (v) { hitstopTime = v; },
    addAfterimage: addAfterimage,
    jumpDust: jumpDust,
    wallJumpDust: wallJumpDust,
    landDust: landDust,
    footDust: footDust,
    dashBurst: dashBurst,
    airJumpBurst: airJumpBurst,
    shardBurst: shardBurst,
    deathBurst: deathBurst,
    gateBurst: gateBurst,
    crumbleDust: crumbleDust,
    springBurst: springBurst,
    ventBurst: ventBurst,
    crackBurst: crackBurst,
    keyBurst: keyBurst,
    switchBurst: switchBurst,
    doorBurst: doorBurst,
    portalBurst: portalBurst,
    checkpointBurst: checkpointBurst,
    webHit: webHit,
    webSnap: webSnap,
    webMiss: webMiss,
    mantleGrip: mantleGrip,
    mantleLand: mantleLand,
    blinkBurst: blinkBurst,
    pulseBurst: pulseBurst,
    particle: particle,
    burst: burst,
    getTime: function () { return time; },
    getThemeId: function () { return themeId; },
    getAirJumpFx: function () {
      var blue = 0;
      for (var i = 0; i < afterimages.length; i++) {
        if (afterimages[i].color === C.azure) blue++;
      }
      return {
        trail: blue,
        bursts: airBursts.length,
        particles: particles.length,
        flash: !!(flashState && flashState.color === C.azure)
      };
    }
  };
})();

