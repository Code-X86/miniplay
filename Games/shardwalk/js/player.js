/* SHARDWALK - courier movement, collision and animation. */
(function () {
  'use strict';

  var T = 16;
  var C = Sprites.COLORS;

  var P = {
    w: 8,
    h: 13,
    maxRun: 150,
    groundAccel: 1300,
    airAccel: 800,
    friction: 1500,
    gravity: 1150,
    maxFall: 380,
    jumpSpeed: 320,
    airJumpSpeed: 300,
    jumpCut: 0.45,
    coyote: 0.10,
    wallCoyote: 0.16,
    jumpBuffer: 0.12,
    wallSlide: 45,
    wallJumpX: 190,
    wallJumpY: 350,
    controlLock: 0.06,
    dashSpeed: 430,
    dashTime: 0.18,
    dashEndKeep: 0.55,
    dashBuffer: 0.12,
    ventAccel: 1400,
    ventRise: 230,
    corner: 3
  };

  // WEB edge mantle: a pull that arrives at the top face of a platform climbs
  // the courier onto it instead of dropping off the edge.
  var MANTLE_REACH = 26;
  var MANTLE_TIME = 0.26;
  var MANTLE_ALIGN_MAX = 3;
  var MANTLE_GRIP = 0.055;

  function Player(world, spawn) {
    this.world = world;
    spawn = spawn || world.spawn;
    this.x = spawn.x;
    this.y = spawn.y;
    this.w = P.w;
    this.h = P.h;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.onWall = 0;
    this.wallTouch = 0;
    this.lastWallDir = 0;
    this.wallCoyote = 0;
    this.coyote = 0;
    this.ridingPlatform = null;
    this.standingOneWay = false;
    this.dropTimer = 0;
    this.jumpCut = false;
    this.jumpHeld = false;
    this.airJumpUsed = false;
    this.airJumpsThisAirtime = 0;
    this.springLock = 0;
    this.controlLock = 0;
    this.dashReady = true;
    this.dashing = false;
    this.dashTime = 0;
    this.dashDir = 1;
    this.dashTrailTimer = 0;
    this.dashCooldown = 0;
    this.inVent = false;
    this.dead = false;
    this.webbing = false;
    this.webAnchor = null;
    this.webTime = 0;
    this.mantling = false;
    this.mantleTime = 0;
    this.mantleDuration = MANTLE_TIME;
    this.mantle = null;
    this.mantleGripTimer = 0;
    this.mantleCount = 0;
    this.mantleCompleted = 0;
    this.jumpedThisFrame = false;
    this.stretch = 0;
    this.stretchTimer = 0;
    this.animFrame = 'idle0';
    this.runPhase = 0;
    this.idlePhase = 0;
    this.stepTimer = 0;
    this.walkParticleTimer = 0;
    this.wallDustTimer = 0.1;
    this.landTimer = 0;
    this.onDeath = null;
    this.onJump = null;
    this.onDash = null;
  }

  Player.prototype.rect = function () {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  };

  Player.prototype.update = function (dt, input) {
    if (this.dead) return;
    var world = this.world;
    this.jumpedThisFrame = false;

    // A mantle owns the courier: gravity, steering, jumps, dashes and the web
    // pull are all off until the climb finishes.
    if (this.mantling) {
      input.consume('jump');
      input.consume('dash');
      this.updateMantle(dt);
      return;
    }

    // Ride a moving platform. The platform has already advanced this step.
    if (this.ridingPlatform && this.onGround) {
      var rp = this.ridingPlatform;
      var stillOn = this.x + this.w > rp.x + 0.5 && this.x < rp.x + rp.w - 0.5 &&
        Math.abs((this.y + this.h) - rp.y) < 3;
      if (stillOn) {
        this.x += rp.dx;
        this.y += rp.dy;
        this.resolveCarry(world);
      } else {
        this.ridingPlatform = null;
      }
    }
    this.ridingPlatform = null;

    this.inVent = world.overlapsVent(this.rect());

    var wasOnGround = this.onGround;
    if (this.dropTimer > 0) this.dropTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.controlLock > 0) this.controlLock -= dt;
    if (this.stretchTimer > 0) {
      this.stretchTimer -= dt;
      if (this.stretchTimer <= 0) this.stretch = 0;
    }
    if (this.springLock > 0) this.springLock = Math.max(0, this.springLock - dt);

    if (wasOnGround) this.coyote = P.coyote;
    else this.coyote = Math.max(0, this.coyote - dt);

    this.probeWall(world, input);
    if (this.wallTouch) this.wallCoyote = P.wallCoyote;
    else this.wallCoyote = Math.max(0, this.wallCoyote - dt);

    var left = input.isDown('left');
    var right = input.isDown('right');
    var inputDir = (right ? 1 : 0) - (left ? 1 : 0);
    var wantJump = input.buffered('jump', P.jumpBuffer);
    var wantDash = input.buffered('dash', P.dashBuffer);
    var heldJump = input.isDown('jump');
    var heldDown = input.isDown('down');
    var startedDrop = false;

    if (this.webbing && (wantJump || wantDash)) this.detachWeb(wantDash ? 'dash' : 'jump');

    // Down + jump drops through one-way platforms.
    if (heldDown && wantJump && wasOnGround && this.standingOneWay) {
      this.dropTimer = 0.20;
      this.y += 1;
      this.onGround = false;
      this.coyote = 0;
      this.vy = Math.max(this.vy, 38);
      input.consume('jump');
      wantJump = false;
      startedDrop = true;
      FX.footDust(this.x + 4, this.y + this.h, 0);
    }

    if (wantJump && !this.dashing) {
      if (wasOnGround || this.coyote > 0) {
        this.groundJump(input);
      } else if ((this.onWall || this.wallCoyote > 0) && this.lastWallDir) {
        this.wallJump(input);
      }
    }

    // Start a dash. Direction comes from held movement, otherwise facing.
    if (wantDash && !this.dashing && this.dashReady && !startedDrop) {
      var dir = inputDir || this.facing;
      this.startDash(dir);
      input.consume('dash');
    }

    if (this.dashing) {
      this.dashTime -= dt;
      this.dashTrailTimer -= dt;
      if (this.dashTrailTimer <= 0) {
        this.dashTrailTimer = 0.027;
        FX.addAfterimage(this.animFrame === 'dash' ? 'dash' : this.animFrame, this.x, this.y, this.facing, this.stretch, C.cyan, 0.20);
      }
      if (this.dashTime <= 0) {
        this.dashing = false;
        this.vx *= P.dashEndKeep;
        this.vy = 0;
        this.dashCooldown = 0.10;
      }
    }

    // Web pull: gravity is off, the courier travels toward the anchor at a
    // slow fixed speed and keeps only a fraction of normal steering.
    if (this.webbing) {
      this.webTime -= dt;
      var wax = this.webAnchor.x - (this.x + this.w / 2);
      var way = this.webAnchor.y - (this.y + this.h / 2);
      var wdist = Math.sqrt(wax * wax + way * way);
      // Close to the anchor, check whether this is a platform top the
      // courier can climb. The normal 16 px release remains the fallback.
      if (wdist <= MANTLE_REACH) {
        var plan = this.mantlePlan(world, this.webAnchor);
        if (plan) {
          this.beginMantle(plan);
          this.updateMantle(dt);
          return;
        }
      }
      if (this.webTime <= 0 || wdist <= 16) {
        this.detachWeb(this.webTime <= 0 ? 'timeout' : 'arrived');
      } else {
        var inv = 1 / Math.max(1, wdist);
        this.vx = wax * inv * 110;
        this.vy = way * inv * 110;
        if (inputDir !== 0) {
          this.facing = inputDir;
          this.vx += inputDir * 24;
          if (this.vx > 78) this.vx = 78;
          if (this.vx < -78) this.vx = -78;
        }
        this.jumpCut = true;
      }
    }

    // Horizontal control.
    if (!this.dashing && !this.webbing) {
      if (inputDir !== 0) {
        if (this.controlLock <= 0) {
          this.facing = inputDir;
          var target = inputDir * P.maxRun;
          var accel = wasOnGround ? P.groundAccel : P.airAccel;
          var opposite = (this.vx > 0 && target < 0) || (this.vx < 0 && target > 0);
          if (opposite || Math.abs(this.vx) < P.maxRun) {
            if (this.vx < target) this.vx = Math.min(target, this.vx + accel * dt);
            else if (this.vx > target) this.vx = Math.max(target, this.vx - accel * dt);
          } else if (wasOnGround && Math.abs(this.vx) > P.maxRun) {
            // Bleed dash/wall-jump excess on the ground, but preserve it in air.
            var bleed = P.friction * dt;
            if (Math.abs(this.vx) - bleed < P.maxRun) this.vx = target;
            else this.vx -= Math.sign(this.vx) * bleed;
          }
        }
      } else if (wasOnGround && this.controlLock <= 0) {
        var fr = P.friction * dt;
        if (Math.abs(this.vx) <= fr) this.vx = 0;
        else this.vx -= Math.sign(this.vx) * fr;
      }

      // Updraft replaces the usual fall while the courier is inside a vent.
      // Existing upward momentum (jump, pad launch) is preserved; the wind
      // only accelerates toward its own rise cap.
      if (this.inVent) {
        if (this.vy > -P.ventRise) {
          this.vy = Math.max(-P.ventRise, this.vy - P.ventAccel * dt);
        }
      } else {
        this.vy += P.gravity * dt;
        if (this.onWall && this.vy > 0 && inputDir === this.onWall) {
          this.vy = Math.min(this.vy, P.wallSlide);
        }
        if (this.vy > P.maxFall) this.vy = P.maxFall;
      }

      // Variable jump height. A pad launch holds its full spring for a beat.
      if (!heldJump && this.vy < 0 && !this.jumpCut && this.springLock <= 0 && !this.inVent) {
        this.vy *= P.jumpCut;
        this.jumpCut = true;
      }
    }

    // Move and collide.
    var fallSpeed = this.vy;
    this.onGround = false;
    this.moveX(world, this.vx * dt);
    this.moveY(world, this.vy * dt, wasOnGround);
    if (this.onGround) this.resetAirJump();

    // If a buffered jump arrives on the landing frame, use it right away.
    if (this.onGround && !this.jumpedThisFrame && !startedDrop && input.buffered('jump', P.jumpBuffer)) {
      this.groundJump(input);
    }

    this.probeWall(world, input);
    if (this.wallTouch) this.wallCoyote = P.wallCoyote;

    // Double jump. It runs after movement so a jump buffered onto the landing
    // frame is spent by the ground jump above. Coyote and wall springs keep
    // priority for their full windows.
    if (wantJump && !this.dashing && !this.jumpedThisFrame &&
        !this.onGround && this.coyote <= 0 && this.wallCoyote <= 0 &&
        !this.wallTouch && !this.onWall && !this.airJumpUsed &&
        this.vy > -P.airJumpSpeed && !this.nearLanding(world) &&
        !this.nearWall(world)) {
      this.airJump(input);
    }

    if (this.y + this.h >= this.world.height * T - 0.01) this.standingOneWay = false;
    else this.updateStandingSurface(world);

    // Dash refills on a firm surface or a wall touch.
    if (!this.dashing && this.dashCooldown <= 0 && (this.onGround || this.wallTouch)) {
      this.dashReady = true;
    }

    // Landing feedback.
    if (!wasOnGround && this.onGround) {
      var impact = Math.abs(fallSpeed);
      if (impact > 100) {
        FX.landDust(this.x + this.w / 2, this.y + this.h, impact);
        AudioSys.play('land');
        this.stretch = -Math.min(1, 0.35 + impact / 500);
        this.stretchTimer = 0.12;
        if (impact > 280) FX.shake(1.5);
        if (this.onLand) this.onLand(impact);
      }
    }

    // Footstep dust.
    if (this.onGround && Math.abs(this.vx) > 95 && !this.dashing) {
      this.walkParticleTimer -= dt;
      if (this.walkParticleTimer <= 0) {
        this.walkParticleTimer = 0.15;
        FX.footDust(this.x + this.w / 2 + (this.facing > 0 ? -2 : 2), this.y + this.h, this.facing);
        if (Math.random() < 0.5) AudioSys.play('step');
      }
    } else {
      this.walkParticleTimer = 0.1;
    }

    // Small grit trail while sliding down a wall.
    if (this.onWall && !this.onGround && this.vy > 25) {
      this.wallDustTimer -= dt;
      if (this.wallDustTimer <= 0) {
        this.wallDustTimer = 0.16;
        FX.burst(this.x + (this.onWall > 0 ? this.w : 0), this.y + this.h * 0.7, 1,
          [C.mist, C.ice, C.steel], {
            angle: -Math.PI / 2, spread: 0.7, speedMin: 6, speedMax: 22,
            lifeMin: 0.14, lifeMax: 0.3, gravity: 90, drag: 1.6, radius: 1
          });
      }
    } else {
      this.wallDustTimer = 0.1;
    }

    this.updateAnimation(dt);

    // Hazards.
    if (world.isDeadly(this.rect()) || world.outOfBounds(this)) {
      this.dead = true;
      if (this.onDeath) this.onDeath();
    }
  };

  Player.prototype.resolveCarry = function (world) {
    // Keep a carried courier out of terrain if a platform brushes a wall.
    var r = this.rect();
    var x0 = Math.floor(r.x / T), x1 = Math.floor((r.x + r.w - 0.1) / T);
    var y0 = Math.floor(r.y / T), y1 = Math.floor((r.y + r.h - 0.1) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (!world.solidAt(tx, ty)) continue;
        var top = ty * T;
        var overlapY = (this.y + this.h) - top;
        if (overlapY > 0 && overlapY < 7) {
          this.y = top - this.h;
          return;
        }
      }
    }
  };

  Player.prototype.startWeb = function (anchor) {
    this.webbing = true;
    this.webAnchor = { x: anchor.x, y: anchor.y, tx: anchor.tx, ty: anchor.ty };
    this.webTime = 1.2;
    this.vx = 0;
    this.vy = 0;
    this.dashing = false;
    this.dashTime = 0;
    this.onGround = false;
    this.coyote = 0;
    this.wallCoyote = 0;
    this.onWall = 0;
    this.ridingPlatform = null;
    this.jumpCut = true;
    this.stretch = 0.25;
    this.stretchTimer = 0.1;
    FX.footDust(this.x + this.w / 2, this.y + this.h, 0);
  };

  Player.prototype.detachWeb = function (reason) {
    if (!this.webbing) return;
    var wasPulling = reason !== 'dash' && reason !== 'jump';
    this.webbing = false;
    this.webAnchor = null;
    this.webTime = 0;
    if (wasPulling) {
      // Let go without a slingshot: the courier simply starts falling again.
      this.vx *= 0.2;
      this.vy = 0;
    }
    if (reason !== 'arrived') FX.webSnap(this.x + this.w / 2, this.y + this.h / 2);
  };

  /* Check whether a WEB anchor is the exposed top edge of static masonry and
     whether an 8 x 13 courier can climb it: a short sideways ease clear of the
     corner, then straight up to feet-on-platform height, then across the top.
     Everything is sampled with real solid/hazard tests, so a wall with no top
     surface, a ceiling, a blocked landing, spikes or a moving platform all
     refuse the mantle and leave the normal pull-and-release in place. */
  Player.prototype.mantlePlan = function (world, anchor) {
    if (!anchor || typeof anchor.tx !== 'number' || typeof anchor.ty !== 'number') return null;
    var tx = anchor.tx, ty = anchor.ty;
    if (!world.solidAt(tx, ty)) return null;
    // Static masonry only. Gates, doors, energy bars, cracked tiles, crumbles
    // and bounce pads keep their original pull behavior.
    if (world.tileChar(tx, ty) !== '#') return null;
    if (world.solidAt(tx, ty - 1)) return null;
    if (world.oneWayAt(tx, ty - 1)) return null;
    if (world.spikeAt(tx, ty - 1)) return null;
    var above = world.tileChar(tx, ty - 1);
    if (above === 'a' || above === 'b' || above === 'E' || above === 'D' ||
        above === 'x' || above === 'c') return null;
    for (var ti = 0; ti < world.timedPlates.length; ti++) {
      var tp = world.timedPlates[ti];
      if (tp.tx === tx && tp.ty === ty - 1) return null;
    }

    var targetX = tx * T + (T - this.w) / 2;
    var targetFeet = ty * T;
    var startCenter = this.x + this.w / 2;
    var startFeet = this.y + this.h;
    if (startFeet <= targetFeet + 0.5) return null;

    var targetCenter = targetX + this.w / 2;
    var dir = targetCenter >= startCenter ? 1 : -1;
    // The climb face beside the anchor must be open; otherwise this is the
    // middle of a wide platform and the vertical leg would pass through it.
    if (world.solidAt(tx - dir, ty)) return null;

    // Climb just outside the platform edge. A tiny sideways ease lets a
    // courier grazing the corner find the face without clipping.
    var edgeCenter = dir > 0
      ? tx * T - this.w / 2 - 0.5
      : (tx + 1) * T + this.w / 2 + 0.5;
    var climbCenter = startCenter;
    if (dir > 0 && climbCenter > edgeCenter) climbCenter = edgeCenter;
    if (dir < 0 && climbCenter < edgeCenter) climbCenter = edgeCenter;
    if (Math.abs(climbCenter - startCenter) > MANTLE_ALIGN_MAX) return null;

    var stand = { x: targetX, y: targetFeet - this.h, w: this.w, h: this.h };
    if (this.mantleRectBlocked(world, stand)) return null;
    if (climbCenter !== startCenter &&
        !this.mantleSegmentClear(world, startCenter, startFeet, climbCenter, startFeet)) return null;
    if (!this.mantleSegmentClear(world, climbCenter, startFeet, climbCenter, targetFeet)) return null;
    if (!this.mantleSegmentClear(world, climbCenter, targetFeet, targetCenter, targetFeet)) return null;

    return {
      tx: tx, ty: ty,
      targetX: targetX, targetFeet: targetFeet, targetCenter: targetCenter,
      climbCenter: climbCenter, dir: dir
    };
  };

  Player.prototype.mantleRectBlocked = function (world, rect) {
    if (rect.x < 0 || rect.y < 0 ||
        rect.x + rect.w > world.width * T ||
        rect.y + rect.h > world.height * T) return true;
    if (this.solidOverlaps(world, rect).length) return true;
    if (world.isDeadly(rect)) return true;
    for (var p = 0; p < world.platforms.length; p++) {
      var plat = world.platforms[p];
      if (rect.x < plat.x + plat.w && rect.x + rect.w > plat.x &&
          rect.y < plat.y + plat.h && rect.y + rect.h > plat.y) return true;
    }
    return false;
  };

  Player.prototype.mantleSegmentClear = function (world, x0, feet0, x1, feet1) {
    var dx = x1 - x0, dy = feet1 - feet0;
    var steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
    if (steps < 1) steps = 1;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var rect = {
        x: x0 + dx * t - this.w / 2,
        y: feet0 + dy * t - this.h,
        w: this.w, h: this.h
      };
      if (this.mantleRectBlocked(world, rect)) return false;
    }
    return true;
  };

  Player.prototype.beginMantle = function (plan) {
    this.mantling = true;
    this.mantleTime = 0;
    this.mantle = {
      startCenter: this.x + this.w / 2,
      startFeet: this.y + this.h,
      climbCenter: plan.climbCenter,
      targetCenter: plan.targetCenter,
      targetFeet: plan.targetFeet,
      dir: plan.dir,
      anchorX: this.webAnchor ? this.webAnchor.x : plan.tx * T + 8,
      anchorY: this.webAnchor ? this.webAnchor.y : plan.ty * T + 8
    };
    this.vx = 0;
    this.vy = 0;
    this.dashing = false;
    this.dashTime = 0;
    this.onGround = false;
    this.onWall = 0;
    this.wallTouch = 0;
    this.ridingPlatform = null;
    this.jumpCut = true;
    this.facing = plan.dir;
    this.animFrame = 'mantle';
    this.stretch = 0.12;
    this.stretchTimer = 0.10;
    this.mantleGripTimer = 0.02;
    this.mantleCount++;
    FX.mantleGrip(this.x + this.w / 2 + plan.dir * 3, this.y + 1, plan.dir);
  };

  Player.prototype.updateMantle = function (dt) {
    var m = this.mantle;
    if (!m) {
      this.mantling = false;
      return;
    }
    this.mantleTime += dt;
    var u = Math.min(1, this.mantleTime / this.mantleDuration);
    var alignEnd = 0.10;
    var upEnd = 0.62;
    function ease(t) { return t * t * (3 - 2 * t); }
    var cx, feet;
    if (u < alignEnd) {
      var a = ease(u / alignEnd);
      cx = m.startCenter + (m.climbCenter - m.startCenter) * a;
      feet = m.startFeet;
    } else if (u < upEnd) {
      var b = ease((u - alignEnd) / (upEnd - alignEnd));
      cx = m.climbCenter;
      feet = m.startFeet + (m.targetFeet - m.startFeet) * b;
    } else {
      var c = ease((u - upEnd) / (1 - upEnd));
      cx = m.climbCenter + (m.targetCenter - m.climbCenter) * c;
      feet = m.targetFeet;
    }
    this.x = cx - this.w / 2;
    this.y = feet - this.h;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.animFrame = 'mantle';
    this.mantleGripTimer -= dt;
    if (u < upEnd && this.mantleGripTimer <= 0) {
      this.mantleGripTimer = MANTLE_GRIP;
      FX.mantleGrip(this.x + this.w / 2 + m.dir * 3, this.y + 1, m.dir);
    }
    if (u >= 1) this.finishMantle();
  };

  Player.prototype.finishMantle = function () {
    var m = this.mantle;
    if (!m) return;
    this.x = m.targetCenter - this.w / 2;
    this.y = m.targetFeet - this.h;
    this.vx = 0;
    this.vy = 0;
    this.mantling = false;
    this.mantleTime = 0;
    this.mantle = null;
    this.onGround = true;
    this.onWall = 0;
    this.wallTouch = 0;
    this.wallCoyote = 0;
    this.coyote = P.coyote;
    this.ridingPlatform = null;
    this.standingOneWay = false;
    this.jumpCut = true;
    this.springLock = 0;
    this.dashReady = true;
    this.resetAirJump();
    this.webbing = false;
    this.webAnchor = null;
    this.webTime = 0;
    this.animFrame = 'idle0';
    this.stretch = -0.18;
    this.stretchTimer = 0.12;
    this.mantleCompleted++;
    FX.mantleLand(this.x + this.w / 2, this.y + this.h, m.dir);
    FX.webSnap(m.anchorX, m.anchorY);
    FX.shake(0.7);
    AudioSys.play('mantle');
  };

  // Death, restart, blink and debug teleports drop the climb without leaving
  // a web strand or a half-finished pose behind.
  Player.prototype.cancelMantle = function () {
    if (!this.mantling) return;
    this.mantling = false;
    this.mantleTime = 0;
    this.mantle = null;
    this.webbing = false;
    this.webAnchor = null;
    this.webTime = 0;
    this.animFrame = this.onGround ? 'idle0' : 'fall';
  };

  Player.prototype.groundJump = function (input) {
    this.vy = -P.jumpSpeed;
    this.onGround = false;
    this.coyote = 0;
    this.jumpCut = false;
    this.jumpedThisFrame = true;
    this.ridingPlatform = null;
    this.stretch = 0.70;
    this.stretchTimer = 0.13;
    input.consume('jump');
    FX.jumpDust(this.x + this.w / 2, this.y + this.h);
    AudioSys.play('jump');
    if (this.onJump) this.onJump();
  };

  Player.prototype.resetAirJump = function () {
    this.airJumpUsed = false;
    this.airJumpsThisAirtime = 0;
  };

  Player.prototype.airJump = function (input) {
    this.vy = -P.airJumpSpeed;
    this.onGround = false;
    this.coyote = 0;
    this.wallCoyote = 0;
    this.jumpCut = false;
    this.jumpedThisFrame = true;
    this.airJumpUsed = true;
    this.airJumpsThisAirtime++;
    this.ridingPlatform = null;
    this.stretch = 0.56;
    this.stretchTimer = 0.11;
    input.consume('jump');
    FX.airJumpBurst(this.x, this.y, this.facing);
    AudioSys.play('airJump');
    if (this.onJump) this.onJump();
  };

  Player.prototype.wallJump = function (input) {
    var dir = this.lastWallDir || this.onWall || 1;
    this.vx = -dir * P.wallJumpX;
    this.vy = -P.wallJumpY;
    this.controlLock = P.controlLock;
    this.onWall = 0;
    this.wallCoyote = 0;
    this.coyote = 0;
    this.jumpCut = false;
    this.jumpedThisFrame = true;
    this.facing = -dir;
    this.ridingPlatform = null;
    this.stretch = 0.65;
    this.stretchTimer = 0.13;
    input.consume('jump');
    FX.jumpDust(this.x + this.w / 2 - dir * 3, this.y + this.h - 2);
    FX.wallJumpDust(this.x + (dir > 0 ? this.w : 0), this.y + this.h * 0.55, dir);
    AudioSys.play('jump');
    if (this.onJump) this.onJump();
  };

  Player.prototype.startDash = function (dir) {
    this.dashing = true;
    this.dashTime = P.dashTime;
    this.dashDir = dir;
    this.facing = dir;
    this.vx = dir * P.dashSpeed;
    this.vy = 0;
    this.dashReady = false;
    this.dashTrailTimer = 0;
    this.jumpCut = true;
    this.stretch = 0;
    this.stretchTimer = 0;
    this.dashCooldown = 0;
    this.ridingPlatform = null;
    FX.dashBurst(this.x + this.w / 2, this.y + this.h / 2, -dir);
    FX.shake(1.0);
    AudioSys.play('dash');
    if (this.onDash) this.onDash();
  };

  Player.prototype.probeWall = function (world, input) {
    var left = this.tileSolidPoint(world, this.x - 1, this.y + 3) ||
      this.tileSolidPoint(world, this.x - 1, this.y + 8) ||
      this.tileSolidPoint(world, this.x - 1, this.y + 11);
    var right = this.tileSolidPoint(world, this.x + this.w + 1, this.y + 3) ||
      this.tileSolidPoint(world, this.x + this.w + 1, this.y + 8) ||
      this.tileSolidPoint(world, this.x + this.w + 1, this.y + 11);

    // Moving platforms can also be wall-jumped from.
    for (var i = 0; i < world.platforms.length; i++) {
      var p = world.platforms[i];
      if (this.y + this.h <= p.y + 2 || this.y >= p.y + p.h) continue;
      if (this.x >= p.x + p.w - 1 && this.x <= p.x + p.w + 2) right = true;
      if (this.x + this.w <= p.x + 1 && this.x + this.w >= p.x - 2) left = true;
    }

    this.wallTouch = left ? -1 : right ? 1 : 0;
    var want = 0;
    if (left && input.isDown('left')) want = -1;
    else if (right && input.isDown('right')) want = 1;
    this.onWall = want;
    if (this.wallTouch) {
      // Any contact arms the spring, even when the courier is not pressing
      // toward the wall at that instant. Sliding still requires input.
      this.lastWallDir = this.wallTouch;
      this.wallCoyote = P.wallCoyote;
      this.resetAirJump();
    }
    if (!this.dashing && this.dashCooldown <= 0 && this.wallTouch) this.dashReady = true;
  };

  Player.prototype.tileSolidPoint = function (world, x, y) {
    return world.solidAt(Math.floor(x / T), Math.floor(y / T));
  };

  // Distance to the first standable surface under the feet, capped at maxDist.
  // Used to keep a jump pressed just before landing in the ground buffer
  // instead of spending it as an air jump.
  Player.prototype.groundBelow = function (world, maxDist) {
    var bottom = this.y + this.h;
    var x0 = Math.floor((this.x + 1) / T);
    var x1 = Math.floor((this.x + this.w - 1) / T);
    var y0 = Math.floor((bottom + 0.5) / T);
    var y1 = Math.floor((bottom + maxDist) / T);
    var best = Infinity;
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (!world.solidAt(tx, ty) && !world.oneWayAt(tx, ty)) continue;
        var d = ty * T - bottom;
        if (d >= -0.5 && d < best) best = d;
      }
    }
    for (var p = 0; p < world.platforms.length; p++) {
      var plat = world.platforms[p];
      if (this.x + this.w <= plat.x + 0.5 || this.x >= plat.x + plat.w - 0.5) continue;
      var pd = plat.y - bottom;
      if (pd >= -0.5 && pd < best) best = pd;
    }
    return best;
  };

  Player.prototype.nearLanding = function (world) {
    if (this.vy <= 0) return false;
    var reach = this.vy * P.jumpBuffer;
    if (reach < 6) reach = 6;
    if (reach > 26) reach = 26;
    return this.groundBelow(world, reach) <= reach;
  };

  // Look ahead for a wall within the jump-buffer travel distance. A jump
  // pressed just before wall contact stays in the buffer for the wall spring
  // instead of spending the air jump.
  Player.prototype.nearWall = function (world) {
    var dir = this.vx > 8 ? 1 : (this.vx < -8 ? -1 : 0);
    if (!dir) return false;
    var reach = Math.abs(this.vx) * P.jumpBuffer;
    if (reach < 6) reach = 6;
    if (reach > 18) reach = 18;
    for (var d = 2; d <= reach; d += 2) {
      var px = dir > 0 ? this.x + this.w + d : this.x - d;
      if (this.tileSolidPoint(world, px, this.y + 3) ||
          this.tileSolidPoint(world, px, this.y + 8) ||
          this.tileSolidPoint(world, px, this.y + 11)) return true;
      for (var p = 0; p < world.platforms.length; p++) {
        var plat = world.platforms[p];
        if (this.y + this.h <= plat.y + 2 || this.y >= plat.y + plat.h) continue;
        if (dir > 0 && px >= plat.x && px <= plat.x + 2) return true;
        if (dir < 0 && px <= plat.x + plat.w && px >= plat.x + plat.w - 2) return true;
      }
    }
    return false;
  };

  Player.prototype.breakCrackedIn = function (world, hits) {
    var broke = false;
    for (var i = 0; i < hits.length; i++) {
      var c = world.crackedAt(hits[i].tx, hits[i].ty);
      if (c && !c.broken && this.dashing) {
        if (world.breakCracked(c.tx, c.ty)) broke = true;
      }
    }
    return broke;
  };

  Player.prototype.moveX = function (world, dx) {
    if (dx === 0) return;
    var oldX = this.x;
    this.x += dx;
    var hits = this.solidOverlaps(world, this.rect());
    if (this.dashing && hits.length && this.breakCrackedIn(world, hits)) {
      hits = this.solidOverlaps(world, this.rect());
    }
    var blocked = false;
    if (hits.length) {
      if (dx > 0) {
        var minLeft = Infinity;
        for (var i = 0; i < hits.length; i++) minLeft = Math.min(minLeft, hits[i].left);
        this.x = minLeft - this.w;
      } else {
        var maxRight = -Infinity;
        for (var j = 0; j < hits.length; j++) maxRight = Math.max(maxRight, hits[j].right);
        this.x = maxRight;
      }
      this.vx = 0;
      blocked = true;
    }

    // Side collisions with moving platforms.
    for (var p = 0; p < world.platforms.length; p++) {
      var plat = world.platforms[p];
      var vOverlap = this.y + this.h > plat.y + 1 && this.y < plat.y + plat.h - 1;
      if (!vOverlap) continue;
      if (dx > 0 && this.x + this.w > plat.x && oldX + this.w <= plat.x + 0.6) {
        this.x = plat.x - this.w;
        this.vx = 0;
        blocked = true;
      } else if (dx < 0 && this.x < plat.x + plat.w && oldX >= plat.x + plat.w - 0.6) {
        this.x = plat.x + plat.w;
        this.vx = 0;
        blocked = true;
      }
    }

    if (blocked && this.dashing) {
      this.dashing = false;
      this.dashTime = 0;
      this.vx = 0;
      this.dashCooldown = 0.08;
    }
  };

  Player.prototype.moveY = function (world, dy, wasOnGround) {
    var oldBottom = this.y + this.h;
    var oldTop = this.y;
    this.y += dy;

    if (dy > 0) {
      var floorTop = Infinity;
      var floorRide = null;
      var solid = this.solidOverlaps(world, this.rect());
      if (this.dashing && solid.length && this.breakCrackedIn(world, solid)) {
        solid = this.solidOverlaps(world, this.rect());
      }
      for (var i = 0; i < solid.length; i++) {
        var top = solid[i].top;
        if (top >= oldBottom - 0.8 || this.y + this.h - top < 10) {
          if (top < floorTop) {
            floorTop = top;
            floorRide = null;
          }
        }
      }
      // One-way tiles only when the feet were above them last step.
      if (this.dropTimer <= 0) {
        var x0 = Math.floor(this.x / T), x1 = Math.floor((this.x + this.w - 0.01) / T);
        var y0 = Math.floor(oldBottom / T) - 1, y1 = Math.floor((this.y + this.h) / T);
        for (var ty = y0; ty <= y1; ty++) {
          for (var tx = x0; tx <= x1; tx++) {
            if (!world.oneWayAt(tx, ty)) continue;
            var oTop = ty * T;
            if (oldBottom <= oTop + 0.7 && this.y + this.h >= oTop && oTop < floorTop) {
              floorTop = oTop;
              floorRide = null;
            }
          }
        }
      }
      // Moving platform surfaces.
      for (var p = 0; p < world.platforms.length; p++) {
        var plat = world.platforms[p];
        if (this.x + this.w <= plat.x + 0.6 || this.x >= plat.x + plat.w - 0.6) continue;
        if (oldBottom <= plat.y + 1.2 && this.y + this.h >= plat.y) {
          if (plat.y < floorTop) {
            floorTop = plat.y;
            floorRide = plat;
          }
        }
      }
      if (floorTop < Infinity) {
        this.y = floorTop - this.h;
        this.vy = 0;
        this.onGround = true;
        this.ridingPlatform = floorRide;
      }
    } else if (dy < 0) {
      var blockers = this.solidOverlaps(world, this.rect());
      if (this.dashing && blockers.length && this.breakCrackedIn(world, blockers)) {
        blockers = this.solidOverlaps(world, this.rect());
      }
      if (blockers.length) {
        var nudge = this.cornerNudge(world, blockers);
        if (nudge !== 0) {
          var oldX = this.x;
          this.x += nudge;
          var still = this.solidOverlaps(world, this.rect());
          if (still.length === 0) {
            return;
          }
          this.x = oldX;
        }
        var ceiling = -Infinity;
        for (var k = 0; k < blockers.length; k++) ceiling = Math.max(ceiling, blockers[k].bottom);
        this.y = ceiling;
        this.vy = 0;
        if (this.dashing) {
          this.dashing = false;
          this.dashTime = 0;
        }
      }
      // Moving platform undersides are solid too.
      for (var mp = 0; mp < world.platforms.length; mp++) {
        var plat = world.platforms[mp];
        if (this.x + this.w <= plat.x + 0.6 || this.x >= plat.x + plat.w - 0.6) continue;
        var under = plat.y + plat.h;
        if (oldTop >= under - 0.5 && this.y < under) {
          this.y = under;
          this.vy = 0;
          if (this.dashing) {
            this.dashing = false;
            this.dashTime = 0;
          }
        }
      }
    }
  };

  Player.prototype.cornerNudge = function (world, blockers) {
    var px = this.x + this.w / 2;
    var best = 0;
    var bestDist = Infinity;
    for (var i = 0; i < blockers.length; i++) {
      var b = blockers[i];
      var bcenter = (b.left + b.right) / 2;
      var dist;
      if (px < bcenter) {
        dist = (this.x + this.w) - b.left;
        if (dist > 0 && dist <= P.corner) {
          var n = -(dist + 0.5);
          if (Math.abs(n) < bestDist) { bestDist = Math.abs(n); best = n; }
        }
      } else {
        dist = b.right - this.x;
        if (dist > 0 && dist <= P.corner) {
          var n2 = dist + 0.5;
          if (Math.abs(n2) < bestDist) { bestDist = Math.abs(n2); best = n2; }
        }
      }
    }
    if (best !== 0) {
      var test = { x: this.x + best, y: this.y, w: this.w, h: this.h };
      if (this.solidOverlaps(world, test).length === 0) return best;
    }
    return 0;
  };

  Player.prototype.solidOverlaps = function (world, rect) {
    var out = [];
    var x0 = Math.floor(rect.x / T);
    var x1 = Math.floor((rect.x + rect.w - 0.01) / T);
    var y0 = Math.floor(rect.y / T);
    var y1 = Math.floor((rect.y + rect.h - 0.01) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (!world.solidAt(tx, ty)) continue;
        if (rect.x + rect.w <= tx * T || rect.x >= (tx + 1) * T) continue;
        if (rect.y + rect.h <= ty * T || rect.y >= (ty + 1) * T) continue;
        out.push({ left: tx * T, right: (tx + 1) * T, top: ty * T, bottom: (ty + 1) * T, tx: tx, ty: ty });
      }
    }
    return out;
  };

  Player.prototype.updateStandingSurface = function (world) {
    this.standingOneWay = false;
    if (!this.onGround) return;
    var x0 = Math.floor((this.x + 1) / T);
    var x1 = Math.floor((this.x + this.w - 1) / T);
    var ty = Math.floor((this.y + this.h + 2) / T);
    for (var tx = x0; tx <= x1; tx++) {
      if (world.oneWayAt(tx, ty)) {
        // Only if the surface is the one directly under our feet.
        if (Math.abs((ty * T) - (this.y + this.h)) < 3) {
          this.standingOneWay = true;
          return;
        }
      }
    }
  };

  Player.prototype.updateAnimation = function (dt) {
    if (this.mantling) {
      this.animFrame = 'mantle';
      return;
    }
    if (this.dashing) {
      this.animFrame = 'dash';
      return;
    }
    if (this.onWall && !this.onGround && this.vy > 0) {
      this.animFrame = 'wall';
      this.facing = this.onWall;
      return;
    }
    if (!this.onGround) {
      this.animFrame = this.vy < 0 ? 'jump' : 'fall';
      return;
    }
    if (Math.abs(this.vx) > 18) {
      this.runPhase += Math.abs(this.vx) * dt / 11;
      this.animFrame = 'run' + (Math.floor(this.runPhase) % 4);
      this.facing = this.vx > 0 ? 1 : -1;
    } else {
      this.idlePhase += dt;
      this.animFrame = Math.floor(this.idlePhase * 1.6) % 2 === 0 ? 'idle0' : 'idle1';
    }
  };

  Player.prototype.draw = function (ctx, camera, opts) {
    if (this.dead) return;
    var sx = Math.round(this.x - camera.x);
    var sy = Math.round(this.y - camera.y);
    if (this.onGround) {
      ctx.fillStyle = 'rgba(5,7,14,0.25)';
      ctx.fillRect(sx + 1, sy + this.h - 1, 6, 1);
      ctx.fillStyle = 'rgba(5,7,14,0.12)';
      ctx.fillRect(sx, sy + this.h - 2, 8, 1);
    }
    Sprites.drawPlayer(ctx, this.animFrame, this.x - camera.x, this.y - camera.y, this.facing, {
      stretch: this.stretch,
      gold: !!(opts && opts.gold)
    });
  };

  Player.TUNING = P;
  window.Player = Player;
})();
