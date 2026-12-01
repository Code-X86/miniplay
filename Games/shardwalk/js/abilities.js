/* SHARDWALK - three unlockable, charge-limited abilities.
   WEB   right-click / E   five charges   cursor-targeted upward tether
   BLINK Q                 three charges  cursor-targeted phase step
   PULSE V / middle mouse  two charges    radial shatter/plate burst
   Charges live only for the current attempt and reset on level start,
   death and restart. Nothing here is written to the save file. */
(function () {
  'use strict';

  var T = 16;
  var W = 480, H = 270;
  var C = Sprites.COLORS;
  var WEB_RANGE = 140;
  var WEB_SPEED = 110;
  var WEB_TIME = 1.2;
  var WEB_RELEASE = 16;
  var BLINK_RANGE = 96;
  var BLINK_MAX_WALLS = 2;
  var PULSE_RADIUS = 80;

  var DEFS = {
    web: {
      id: 'web', name: 'WEB', charges: 5, control: 'RIGHT-CLICK', short: 'RMB',
      color: C.cyan, dark: '#163d3c'
    },
    blink: {
      id: 'blink', name: 'BLINK', charges: 3, control: 'Q', short: 'Q',
      color: C.violet, dark: '#2a1e4a'
    },
    pulse: {
      id: 'pulse', name: 'PULSE', charges: 2, control: 'V', short: 'V',
      color: C.amber, dark: '#3d2c12'
    }
  };
  var ORDER = ['web', 'blink', 'pulse'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function px(v) { return Math.round(v); }

  function tileOf(x, y) {
    return { tx: Math.floor(x / T), ty: Math.floor(y / T) };
  }

  function bresenham(x0, y0, x1, y1, visit) {
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    var dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    var guard = 0;
    while (guard++ < 512) {
      if (visit(x0, y0) === false) return;
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function lineSolidTiles(world, ax, ay, bx, by, skipStart) {
    var seen = Object.create(null);
    var list = [];
    var startTile = tileOf(ax, ay);
    var endTile = tileOf(bx, by);
    bresenham(startTile.tx, startTile.ty, endTile.tx, endTile.ty, function (tx, ty) {
      if (skipStart && tx === startTile.tx && ty === startTile.ty) return;
      if (tx === endTile.tx && ty === endTile.ty) return;
      if (!world.solidAt(tx, ty)) return;
      var key = tx + ',' + ty;
      if (seen[key]) return;
      seen[key] = true;
      list.push({ tx: tx, ty: ty });
    });
    return list;
  }

  function solidInRect(world, rect) {
    var x0 = Math.floor(rect.x / T), x1 = Math.floor((rect.x + rect.w - 0.01) / T);
    var y0 = Math.floor(rect.y / T), y1 = Math.floor((rect.y + rect.h - 0.01) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (world.solidAt(tx, ty)) return { tx: tx, ty: ty };
      }
    }
    return null;
  }

  function blockingTileAt(world, tx, ty) {
    var ch = world.tileChar(tx, ty);
    if (ch === 'a' || ch === 'b' || ch === 'E' || ch === 'D') return true;
    // Timed plates are marker objects stripped from the physics map, so they
    // need an explicit check. They are delicate hardware, not a phase target.
    for (var i = 0; i < world.timedPlates.length; i++) {
      var p = world.timedPlates[i];
      if (p.tx === tx && p.ty === ty) return true;
    }
    return false;
  }

  function AbilitySystem(game) {
    this.game = game;
    this.available = [];
    this.charges = { web: 0, blink: 0, pulse: 0 };
    this.used = { web: 0, blink: 0, pulse: 0 };
    this.flash = { web: 0, blink: 0, pulse: 0 };
    this.empty = { web: 0, blink: 0, pulse: 0 };
    this.webPulse = 0;
    this.lastAnchor = null;
    this.lastAnchorFade = 0;
    this.pulses = [];
    this.blinkGlow = 0;
    this.denyCooldown = 0;
    this.bannerTimer = 0;
    this.hint = '';
    this.reset(true);
  }

  AbilitySystem.prototype.reset = function (configure) {
    if (configure) this.configure();
    for (var i = 0; i < ORDER.length; i++) {
      var id = ORDER[i];
      this.charges[id] = this.isAvailable(id) ? DEFS[id].charges : 0;
      this.used[id] = 0;
      this.flash[id] = 0;
      this.empty[id] = 0;
    }
    this.webPulse = 0;
    this.lastAnchor = null;
    this.lastAnchorFade = 0;
    this.pulses = [];
    this.blinkGlow = 0;
    this.denyCooldown = 0;
  };

  AbilitySystem.prototype.configure = function () {
    var game = this.game;
    var def = window.LEVELS[game.levelIndex];
    var owned = game.save.abilities || {};
    this.available = [];
    if (def && def.abilities) {
      for (var i = 0; i < def.abilities.length; i++) {
        var id = def.abilities[i];
        if (DEFS[id] && owned[id]) this.available.push(id);
      }
    }
  };

  AbilitySystem.prototype.beginLevel = function () {
    this.reset(true);
    this.bannerTimer = 6.2;
    for (var i = 0; i < ORDER.length; i++) this.flash[ORDER[i]] = 0.65;
  };

  AbilitySystem.prototype.isAvailable = function (id) {
    return this.available.indexOf(id) >= 0;
  };

  AbilitySystem.prototype.chargesOf = function (id) {
    return this.charges[id] || 0;
  };

  AbilitySystem.prototype.infinite = function () {
    return !!(this.game && this.game.save && this.game.save.secrets && this.game.save.secrets.infinite);
  };

  AbilitySystem.prototype.chargeText = function (id) {
    if (this.isAvailable(id) && this.infinite()) return 'INF';
    return String(this.charges[id] || 0);
  };

  AbilitySystem.prototype.canUse = function (id) {
    return this.isAvailable(id) && (this.charges[id] > 0 || this.infinite());
  };

  AbilitySystem.prototype.spend = function (id) {
    // ENDLESS CHARGES keeps the counter at its capacity while still tracking
    // that the ability was used. Charges still reset normally on restart,
    // death and level start.
    if (!this.infinite()) this.charges[id] = Math.max(0, this.charges[id] - 1);
    this.used[id] = (this.used[id] || 0) + 1;
    this.flash[id] = 0.28;
    if (!this.infinite() && this.charges[id] === 0) this.empty[id] = 0.7;
  };

  AbilitySystem.prototype.deny = function (id, soft) {
    if (this.denyCooldown > 0) return;
    this.denyCooldown = 0.16;
    this.empty[id] = 0.55;
    AudioSys.play(soft ? 'abilityMiss' : 'denied');
  };

  AbilitySystem.prototype.update = function (dt, input) {
    var game = this.game;
    var player = game.player;
    var world = game.world;
    if (!player || !world) return;
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.denyCooldown = Math.max(0, this.denyCooldown - dt);
    this.webPulse += dt;
    if (this.lastAnchorFade > 0) this.lastAnchorFade = Math.max(0, this.lastAnchorFade - dt);
    this.blinkGlow = Math.max(0, this.blinkGlow - dt);
    for (var i = 0; i < ORDER.length; i++) {
      var id = ORDER[i];
      if (this.flash[id] > 0) this.flash[id] = Math.max(0, this.flash[id] - dt);
      if (this.empty[id] > 0) this.empty[id] = Math.max(0, this.empty[id] - dt);
    }
    for (var p = this.pulses.length - 1; p >= 0; p--) {
      this.pulses[p].life -= dt;
      if (this.pulses[p].life <= 0) this.pulses.splice(p, 1);
    }

    if (player.dead || game.dying) return;

    var aimX = input.mouseX + game.camera.x;
    var aimY = input.mouseY + game.camera.y;

    // WEB -----------------------------------------------------------------
    if (this.isAvailable('web')) {
      var webDown = input.mouseWasPressed(2) || input.wasPressed('web');
      if (webDown && !player.mantling) {
        if (player.webbing) {
          if (player.detachWeb) player.detachWeb('release');
          AudioSys.play('webSnap');
          this.flash.web = 0.2;
        } else if (!this.canUse('web')) {
          this.deny('web', true);
        } else {
          var anchor = this.findWebAnchor(aimX, aimY);
          if (anchor) {
            this.spend('web');
            player.startWeb(anchor);
            this.lastAnchor = anchor;
            this.lastAnchorFade = 1;
            FX.webHit(anchor.x, anchor.y, player.x + player.w / 2, player.y + player.h / 2, anchor.tx, anchor.ty);
            AudioSys.play('web');
          } else {
            FX.webMiss(aimX, aimY);
            AudioSys.play('abilityMiss');
            this.empty.web = Math.max(this.empty.web, 0.22);
            this.denyCooldown = 0.12;
          }
        }
      }
    }

    // BLINK ---------------------------------------------------------------
    if (this.isAvailable('blink') && input.wasPressed('blink')) {
      if (!this.canUse('blink')) {
        this.deny('blink', true);
      } else {
        var plan = this.blinkPlan(aimX, aimY);
        if (plan) {
          this.spend('blink');
          this.executeBlink(plan, player);
          AudioSys.play('blink');
        } else {
          FX.webMiss(aimX, aimY);
          AudioSys.play('abilityMiss');
          this.denyCooldown = 0.12;
        }
      }
    }

    // PULSE ---------------------------------------------------------------
    var pulseDown = input.wasPressed('pulse') || input.mouseWasPressed(1);
    if (this.isAvailable('pulse') && pulseDown) {
      if (!this.canUse('pulse')) {
        this.deny('pulse', true);
      } else {
        var cx = player.x + player.w / 2;
        var cy = player.y + player.h / 2;
        this.spend('pulse');
        var result = world.pulse(cx, cy, PULSE_RADIUS);
        this.pulses.push({ x: cx, y: cy, life: 0.42, max: 0.42, walls: result.walls, plates: result.plates });
        FX.pulseBurst(cx, cy, PULSE_RADIUS, result.walls > 0 || result.plates > 0);
        FX.shake(2.4);
        AudioSys.play('pulse');
      }
    }
  };

  AbilitySystem.prototype.findWebAnchor = function (aimX, aimY) {
    var player = this.game.player;
    var world = this.game.world;
    if (!player || !world) return null;
    var cx = player.x + player.w / 2;
    var cy = player.y + player.h / 2;
    var pcx = Math.floor(cx / T), pcy = Math.floor(cy / T);
    var span = Math.ceil(WEB_RANGE / T) + 1;
    var best = null;
    var bestD = Infinity;
    for (var ty = pcy - span; ty <= pcy + span; ty++) {
      for (var tx = pcx - span; tx <= pcx + span; tx++) {
        if (!world.solidAt(tx, ty)) continue;
        var ch = world.tileChar(tx, ty);
        if (ch === 'a' || ch === 'b' || ch === 'E' || ch === 'D') continue;
        var ax = tx * T + 8;
        var ay = ty * T + 8;
        if (ay >= player.y + 2) continue; // must be above the courier
        var dx = ax - cx, dy = ay - cy;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > WEB_RANGE || dist < 14) continue;
        // Clear line of sight: the anchor is solid, every tile before it is not.
        if (lineSolidTiles(world, cx, cy, ax, ay, true).length > 0) continue;
        // Nearest valid anchor to the cursor.
        var lx = clamp(aimX, tx * T, tx * T + T);
        var ly = clamp(aimY, ty * T, ty * T + T);
        var cdx = lx - aimX, cdy = ly - aimY;
        var cursorD = cdx * cdx + cdy * cdy;
        // The cursor has to actually point at masonry. Empty-space clicks
        // miss even when some other anchor is technically in range.
        if (cursorD > 20 * 20) continue;
        if (cursorD < bestD) {
          bestD = cursorD;
          best = { tx: tx, ty: ty, x: ax, y: ay, dist: dist };
        }
      }
    }
    return best;
  };

  AbilitySystem.prototype.blinkPlan = function (aimX, aimY) {
    var player = this.game.player;
    var world = this.game.world;
    if (!player || !world) return null;
    var cx = player.x + player.w / 2;
    var cy = player.y + player.h / 2;
    var dx = aimX - cx, dy = aimY - cy;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 6) return null;
    var travel = Math.min(BLINK_RANGE, len);
    var targetX = cx + dx / len * travel;
    var targetY = cy + dy / len * travel;
    var dest = {
      x: targetX - player.w / 2,
      y: targetY - player.h / 2,
      w: player.w,
      h: player.h
    };
    if (dest.x < 0 || dest.y < 0) return null;
    if (dest.x + dest.w > world.width * T || dest.y + dest.h > world.height * T) return null;
    if (solidInRect(world, dest)) return null;
    for (var pi = 0; pi < world.platforms.length; pi++) {
      var plat = world.platforms[pi];
      if (dest.x < plat.x + plat.w && dest.x + dest.w > plat.x &&
          dest.y < plat.y + plat.h && dest.y + dest.h > plat.y) return null;
    }
    if (world.isDeadly(dest)) return null;
    var x0 = Math.floor(dest.x / T), x1 = Math.floor((dest.x + dest.w - 0.01) / T);
    var y0 = Math.floor(dest.y / T), y1 = Math.floor((dest.y + dest.h - 0.01) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (blockingTileAt(world, tx, ty)) return null;
      }
    }
    // Sample the line and count unique solid tiles crossed. A one-tile wall
    // costs one, a two-tile wall two; three or more is a failed phase.
    var walls = lineSolidTiles(world, cx, cy, targetX, targetY, true);
    if (walls.length > BLINK_MAX_WALLS) return null;
    return {
      x: dest.x, y: dest.y,
      cx: targetX, cy: targetY,
      walls: walls,
      fromX: cx, fromY: cy
    };
  };

  AbilitySystem.prototype.executeBlink = function (plan, player) {
    if (player.cancelMantle) player.cancelMantle();
    var sx = player.x, sy = player.y;
    FX.addAfterimage('dash', sx, sy, player.facing, 0, C.violet, 0.3);
    for (var i = 1; i <= 3; i++) {
      var t = i / 4;
      FX.addAfterimage(i === 3 ? 'idle0' : 'dash',
        sx + (plan.x - sx) * t, sy + (plan.y - sy) * t,
        player.facing, 0, C.violet, 0.18 + i * 0.03);
    }
    FX.blinkBurst(plan.fromX, plan.fromY, plan.cx, plan.cy);
    player.x = plan.x;
    player.y = plan.y;
    player.vx = 0;
    player.vy = 0;
    player.dashing = false;
    player.dashTime = 0;
    player.dashCooldown = 0.06;
    player.onGround = false;
    player.ridingPlatform = null;
    player.jumpCut = true;
    player.stretch = 0.2;
    player.stretchTimer = 0.1;
    if (player.webbing && player.detachWeb) player.detachWeb('blink');
    this.blinkGlow = 0.35;
    // The jump is instant: render it without blending from the old spot.
    if (this.game && this.game.syncInterpPlayer) this.game.syncInterpPlayer();
  };

  /* ------------------------------------------------------------- drawing */
  function drawLine(ctx, x0, y0, x1, y1, color, alpha) {
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    var dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    var guard = 0;
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var x = Math.round(x0), y = Math.round(y0);
    var ex = Math.round(x1), ey = Math.round(y1);
    while (guard++ < 512) {
      ctx.fillRect(x, y, 1, 1);
      if (x === ex && y === ey) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
    ctx.globalAlpha = 1;
  }

  function drawCircle(ctx, cx, cy, r, color, thickness, alpha) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var steps = Math.max(24, Math.ceil(r * 5));
    for (var i = 0; i < steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      var x = Math.round(cx + Math.cos(a) * r);
      var y = Math.round(cy + Math.sin(a) * r);
      ctx.fillRect(x, y, thickness || 1, thickness || 1);
    }
    ctx.globalAlpha = 1;
  }

  AbilitySystem.prototype.drawWorld = function (ctx, camera, player) {
    var camX = camera.x, camY = camera.y;
    var anchor = player && player.webbing ? player.webAnchor : null;
    if (!anchor && this.lastAnchorFade > 0) anchor = this.lastAnchor;
    if (anchor) {
      var ax = px(anchor.x - camX), ay = px(anchor.y - camY);
      var fade = player && player.webbing ? 1 : this.lastAnchorFade;
      if (player && player.webbing) {
        var sx = px(player.x + player.w / 2 - camX);
        var sy = px(player.y + player.h / 2 - camY);
        // A taut, bright strand with a darker guide pixel beneath it.
        drawLine(ctx, sx, sy + 1, ax, ay + 1, C.ink, 0.55);
        drawLine(ctx, sx, sy, ax, ay, C.white, 0.85);
        drawLine(ctx, sx + 1, sy, ax + 1, ay, C.cyan, 0.55);
        // Small strands fanning off the main line.
        for (var s = 1; s <= 3; s++) {
          var f = s / 4;
          var mx = Math.round(sx + (ax - sx) * f);
          var my = Math.round(sy + (ay - sy) * f);
          ctx.fillStyle = C.ice;
          ctx.globalAlpha = 0.45;
          ctx.fillRect(mx + 2, my - 1, 1, 1);
          ctx.fillRect(mx - 2, my + 1, 1, 1);
          ctx.globalAlpha = 1;
        }
      }
      // Anchor splat: a bright node with radiating silk.
      ctx.globalAlpha = fade;
      drawCircle(ctx, ax, ay, 4, C.ink, 1, 0.8 * fade);
      drawCircle(ctx, ax, ay, 3, C.cyan, 1, fade);
      ctx.fillStyle = C.white;
      ctx.fillRect(ax - 1, ay - 1, 2, 2);
      for (var k = 0; k < 8; k++) {
        var a2 = (k / 8) * Math.PI * 2 + this.webPulse * 0.4;
        var ex = Math.round(ax + Math.cos(a2) * 6);
        var ey = Math.round(ay + Math.sin(a2) * 6);
        drawLine(ctx, ax, ay, ex, ey, k % 2 ? C.cyan : C.ice, 0.5 * fade);
      }
      ctx.globalAlpha = 1;
    }

    // Pulse rings are expanding in world space.
    for (var i = 0; i < this.pulses.length; i++) {
      var p = this.pulses[i];
      var u = 1 - p.life / p.max;
      var r = 4 + (PULSE_RADIUS - 4) * Math.min(1, u * 1.05);
      var a = 1 - u;
      var ccx = px(p.x - camX), ccy = px(p.y - camY);
      drawCircle(ctx, ccx, ccy, r, p.walls > 0 || p.plates > 0 ? C.amber : C.ice, 1, a * 0.85);
      drawCircle(ctx, ccx, ccy, r * 0.72, C.white, 1, a * 0.28);
      if (u < 0.5) drawCircle(ctx, ccx, ccy, r * 0.4, C.amber, 1, a * 0.4);
    }
  };

  AbilitySystem.prototype.drawCrosshair = function (ctx, input, paused) {
    if (!this.isAvailable('web')) return;
    if (paused || !input.mouseIn) return;
    var x = Math.round(input.mouseX);
    var y = Math.round(input.mouseY);
    var wx = x + this.game.camera.x;
    var wy = y + this.game.camera.y;
    var target = this.game.player && this.game.player.webbing ? null : this.findWebAnchor(wx, wy);
    var col = target ? C.cyan : C.mist;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = C.ink;
    ctx.fillRect(x - 5, y - 5, 11, 11);
    ctx.fillStyle = col;
    ctx.fillRect(x - 6, y, 3, 1);
    ctx.fillRect(x + 4, y, 3, 1);
    ctx.fillRect(x, y - 6, 1, 3);
    ctx.fillRect(x, y + 4, 1, 3);
    ctx.fillRect(x, y, 1, 1);
    if (target) {
      var tx = Math.round(target.x - this.game.camera.x);
      var ty = Math.round(target.y - this.game.camera.y);
      ctx.fillStyle = C.white;
      ctx.fillRect(tx - 5, ty - 5, 2, 1);
      ctx.fillRect(tx - 5, ty - 5, 1, 2);
      ctx.fillRect(tx + 4, ty - 5, 2, 1);
      ctx.fillRect(tx + 5, ty - 5, 1, 2);
      ctx.fillRect(tx - 5, ty + 4, 2, 1);
      ctx.fillRect(tx - 5, ty + 5, 1, 2);
      ctx.fillRect(tx + 4, ty + 4, 2, 1);
      ctx.fillRect(tx + 5, ty + 5, 1, 2);
    }
    ctx.restore();
  };

  AbilitySystem.prototype.describe = function (id) {
    var d = DEFS[id];
    return d ? d.name + ' ' + this.charges[id] : '';
  };

  AbilitySystem.DEFS = DEFS;
  AbilitySystem.ORDER = ORDER;
  AbilitySystem.PULSE_RADIUS = PULSE_RADIUS;
  AbilitySystem.WEB_RANGE = WEB_RANGE;
  AbilitySystem.BLINK_RANGE = BLINK_RANGE;
  window.Abilities = AbilitySystem;
})();
