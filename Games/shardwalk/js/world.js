/* SHARDWALK - level parsing, collisions, puzzle state and world rendering. */
(function () {
  'use strict';

  var T = 16;
  var C = Sprites.COLORS;

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function World(def, index) {
    if (!def) throw new Error('World: missing level definition');
    this.def = def;
    this.index = index || 0;
    this.id = def.id;
    this.name = def.name;
    this.theme = def.theme;
    this.seed = 1 + this.index * 71;
    this.rows = def.rows;
    this.height = def.rows.length;
    this.width = Math.max.apply(null, def.rows.map(function (r) { return r.length; }));
    this.time = 0;
    this.keys = 0;
    this.keysTotal = 0;
    this.keysRequired = def.keysRequired == null ? 1 : def.keysRequired;
    this.doorsOpened = false;
    this.reachedExit = false;
    this.attempt = 0;
    this.onShard = null;
    this.onKey = null;
    this.onDoor = null;
    this.onSwitch = null;
    this.onExit = null;
    this.onCrumble = null;
    this.gateOpen = { a: false, b: false };
    this.gateWanted = { a: false, b: false };
    this.gateProgress = { a: 0, b: 0 };
    this.pendingClose = { a: false, b: false };
    this.timedGateOpen = false;
    this.timedGateProgress = 0;
    this.timedGatePendingClose = false;
    this.timedTimer = 0;
    this.timedDuration = 3.0;
    this.timedTickTimer = 0;
    this.timedHumTimer = 0;
    this.timedPresses = 0;
    this._ventSfxTimer = 0;
    this._ventWasIn = false;
    this.onCrack = null;
    this.onTimedGate = null;
    this.plates = [];
    this.gates = [];
    this.timedPlates = [];
    this.energyGates = [];
    this.crackedWalls = [];
    this.vents = [];
    this.doors = [];
    this.pads = [];
    this.crumbles = [];
    this.shards = [];
    this.shardSense = false;
    this.torches = [];
    this.vines = [];
    this.waters = [];
    this.pillars = [];
    this.authoredDecor = [];
    this.dressing = [];
    this.platforms = [];
    this.spawn = null;
    this.spawnTile = null;
    this.exit = null;
    this.exitTile = null;
    this.checkpoint = null;
    this.checkpointReached = false;

    this._parse();
    this._validateDecor();
    this._buildPhysicsMap();
    this._buildDressing();
    this._buildStatics();
    this._findCheckpoint();
  }

  World.prototype._parse = function () {
    var rows = this.rows;
    if (!Array.isArray(rows) || rows.length < 4) throw new Error('World: level ' + this.id + ' has no rows');
    for (var r = 0; r < rows.length; r++) {
      if (typeof rows[r] !== 'string') throw new Error('World: non-string row ' + r + ' in ' + this.id);
      if (rows[r].length !== this.width) {
        throw new Error('World: row ' + r + ' of ' + this.id + ' is ' + rows[r].length + ' wide, expected ' + this.width);
      }
    }

    var pCount = 0, xCount = 0;
    for (var y = 0; y < this.height; y++) {
      for (var x = 0; x < this.width; x++) {
        var ch = rows[y][x];
        if (ch === 'P') {
          pCount++;
          this.spawnTile = { x: x, y: y };
          this.spawn = { x: x * T + T / 2 - 4, y: (y + 1) * T - 13, tx: x, ty: y };
        } else if (ch === 'X') {
          xCount++;
          this.exitTile = { x: x, y: y };
          this.exit = { tx: x, ty: y, cx: x * T + 8, baseY: (y + 1) * T };
        } else if (ch === '1' || ch === '2' || ch === '3') {
          this.shards.push({
            index: Number(ch) - 1, tx: x, ty: y,
            x: x * T + 8, y: y * T + 8, got: false
          });
        } else if (ch === 'K') {
          this.keysTotal++;
          this.keysList = this.keysList || [];
          this.keysList.push({ tx: x, ty: y, x: x * T + 8, y: y * T + 8, got: false });
        } else if (ch === 'A' || ch === 'B') {
          this.plates.push({
            tx: x, ty: y, color: ch.toLowerCase(),
            occupied: false, wasOccupied: false
          });
        } else if (ch === 'a' || ch === 'b') {
          this.gates.push({ tx: x, ty: y, color: ch, seed: Sprites.hash(x, y, this.seed) });
        } else if (ch === 'E') {
          this.energyGates.push({ tx: x, ty: y, seed: Sprites.hash(x, y, this.seed) });
        } else if (ch === 'C') {
          this.timedPlates.push({
            tx: x, ty: y, occupied: false, wasOccupied: false, presses: 0
          });
        } else if (ch === 'x') {
          this.crackedWalls.push({
            tx: x, ty: y, broken: false, seed: Sprites.hash(x, y, this.seed)
          });
        } else if (ch === 'U') {
          this.vents.push({ tx: x, ty: y, seed: Sprites.hash(x, y, this.seed) });
        } else if (ch === 'D') {
          this.doors.push({ tx: x, ty: y });
        } else if (ch === 'c') {
          this.crumbles.push({
            tx: x, ty: y, x: x * T, y: y * T,
            state: 'idle', timer: 0, fallY: 0, fallVy: 0,
            respawn: 0, alpha: 1, seed: Sprites.hash(x, y, this.seed)
          });
        } else if (ch === 'S') {
          this.pads.push({
            tx: x, ty: y, x: x * T, y: y * T,
            cooldown: 0, squash: 0, bounces: 0,
            seed: Sprites.hash(x, y, this.seed)
          });
        } else if (ch === 't') {
          this.torches.push({ tx: x, ty: y, phase: Sprites.hash(x, y, this.seed) * 6 });
        } else if (ch === '|') {
          this.vines.push({ tx: x, ty: y, seed: Sprites.hash(x, y, this.seed), length: 14 + Math.floor(Sprites.hash(y, x, this.seed) * 20) });
        } else if (ch === '~') {
          this.waters.push({ tx: x, ty: y });
        } else if (ch === '*') {
          this.pillars.push({ tx: x, ty: y });
        } else if ('rqypowhng'.indexOf(ch) >= 0) {
          var decorTypes = { r: 'rubble', q: 'crate', y: 'pillar', p: 'brazier', o: 'roots', w: 'puddle', h: 'relief', n: 'chain', g: 'arch' };
          this.authoredDecor.push({ tx: x, ty: y, type: decorTypes[ch] });
        } else if (ch === 'm') {
          // Position is supplied by the level's platform metadata; the marker
          // exists so the ASCII map documents the platform's starting point.
          this._mMarkers = (this._mMarkers || 0) + 1;
        }
      }
    }
    if (pCount !== 1) throw new Error('World: level ' + this.id + ' must have exactly one P (found ' + pCount + ')');
    if (xCount !== 1) throw new Error('World: level ' + this.id + ' must have exactly one X (found ' + xCount + ')');
    if (!this.spawn || !this.exit) throw new Error('World: level ' + this.id + ' has no spawn or exit');

    var meta = this.def.platforms || [];
    for (var i = 0; i < meta.length; i++) {
      var m = meta[i];
      var px = (m.x || 0) * T;
      var py = (m.y || 0) * T;
      this.platforms.push({
        x: px, y: py, baseX: px, baseY: py,
        w: (m.w || 3) * T, h: 7,
        axis: m.axis === 'y' ? 'y' : 'x',
        range: (m.range == null ? 3 : m.range) * T,
        speed: m.speed || 40,
        phase: m.phase == null ? 0 : m.phase,
        prevX: px, prevY: py, dx: 0, dy: 0,
        tOffset: 0
      });
    }
  };

  World.prototype._mountInfo = function (type, tx, ty) {
    if (type === 'relief') {
      var left = this.rows[ty] && this.rows[ty][tx - 1] === '#';
      var right = this.rows[ty] && this.rows[ty][tx + 1] === '#';
      if (!left && !right) return { ok: false };
      return { ok: true, mount: left && right ? 'both' : (left ? 'left' : 'right') };
    }
    if (type === 'chain') {
      for (var d = 1; d <= 5; d++) {
        var row = this.rows[ty - d];
        if (row && row[tx] === '#') {
          return { ok: true, anchorY: (ty - d + 1) * T };
        }
      }
      return { ok: false };
    }
    return { ok: true };
  };

  World.prototype._validateDecor = function () {
    for (var i = 0; i < this.authoredDecor.length; i++) {
      var d = this.authoredDecor[i];
      if (d.type !== 'relief' && d.type !== 'chain') continue;
      if (!this._mountInfo(d.type, d.tx, d.ty).ok) {
        throw new Error('World: ' + this.id + ' ' + d.type + ' at (' + d.tx + ',' + d.ty + ') has no ' +
          (d.type === 'relief' ? 'adjacent wall' : 'solid anchor within 5 rows above'));
      }
    }
  };

  World.prototype._buildPhysicsMap = function () {
    // The parsed map is kept as rows; solidity checks are stateful because of
    // gates, doors and crumbling blocks.
    this.map = this.rows.map(function (r) { return r.split(''); });
    // Remove marker tiles from the physics/rendering map.
    for (var y = 0; y < this.height; y++) {
      for (var x = 0; x < this.width; x++) {
        var ch = this.map[y][x];
        if (ch === 'P' || ch === 'X' || ch === 'K' || ch === 'A' || ch === 'B' || ch === 'C' ||
            ch === '1' || ch === '2' || ch === '3' || ch === 'm' ||
            ch === 't' || ch === '|' || ch === '~' || ch === '*' ||
            'rqypowhng'.indexOf(ch) >= 0) {
          this.map[y][x] = '.';
        }
      }
    }
  };

  World.prototype.rawAt = function (tx, ty) {
    if (ty < 0 || ty >= this.height || tx < 0 || tx >= this.width) {
      if (tx < 0 || tx >= this.width || ty < 0) return '#';
      return '.';
    }
    return this.map[ty][tx];
  };

  World.prototype.crumbleAt = function (tx, ty) {
    for (var i = 0; i < this.crumbles.length; i++) {
      var c = this.crumbles[i];
      if (c.tx === tx && c.ty === ty) return c;
    }
    return null;
  };

  World.prototype.doorAt = function (tx, ty) {
    for (var i = 0; i < this.doors.length; i++) {
      if (this.doors[i].tx === tx && this.doors[i].ty === ty) return this.doors[i];
    }
    return null;
  };

  World.prototype.crackedAt = function (tx, ty) {
    for (var i = 0; i < this.crackedWalls.length; i++) {
      var c = this.crackedWalls[i];
      if (c.tx === tx && c.ty === ty) return c;
    }
    return null;
  };

  World.prototype.ventAt = function (tx, ty) {
    for (var i = 0; i < this.vents.length; i++) {
      if (this.vents[i].tx === tx && this.vents[i].ty === ty) return this.vents[i];
    }
    return null;
  };

  World.prototype.energyGateAt = function (tx, ty) {
    for (var i = 0; i < this.energyGates.length; i++) {
      if (this.energyGates[i].tx === tx && this.energyGates[i].ty === ty) return this.energyGates[i];
    }
    return null;
  };

  World.prototype.overlapsVent = function (rect) {
    var x0 = Math.floor((rect.x + 1) / T);
    var x1 = Math.floor((rect.x + rect.w - 1) / T);
    var y0 = Math.floor((rect.y + 1) / T);
    var y1 = Math.floor((rect.y + rect.h - 1) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (this.ventAt(tx, ty)) return true;
      }
    }
    return false;
  };

  World.prototype.breakCracked = function (tx, ty) {
    var c = this.crackedAt(tx, ty);
    if (!c || c.broken) return false;
    c.broken = true;
    FX.crackBurst(tx * T + 8, ty * T + 8, this.theme);
    FX.shake(2.6);
    AudioSys.play('crack');
    if (this.onCrack) this.onCrack(c);
    return true;
  };

  // PULSE: a radial utility burst. It only affects cracked masonry and timed
  // plates; normal tiles, doors and colour gates are untouched.
  World.prototype.pulse = function (cx, cy, radius) {
    var walls = 0, plates = 0;
    var r2 = radius * radius;
    for (var i = 0; i < this.crackedWalls.length; i++) {
      var c = this.crackedWalls[i];
      if (c.broken) continue;
      var cdx = c.tx * T + 8 - cx;
      var cdy = c.ty * T + 8 - cy;
      if (cdx * cdx + cdy * cdy > r2) continue;
      if (this.breakCracked(c.tx, c.ty)) walls++;
    }
    for (var j = 0; j < this.timedPlates.length; j++) {
      var p = this.timedPlates[j];
      var pdx = p.tx * T + 8 - cx;
      var pdy = p.ty * T + 8 - cy;
      if (pdx * pdx + pdy * pdy > r2) continue;
      p.presses++;
      this.pressTimedPlate();
      FX.switchBurst(p.tx * T + 8, p.ty * T + 12, C.amber);
      FX.gateBurst(p.tx * T + 8, p.ty * T + 8, C.amber);
      plates++;
    }
    return { walls: walls, plates: plates };
  };

  // A shard tucked behind an unbroken cracked wall stays out of sight until
  // the masonry is opened.
  World.prototype.shardHidden = function (shard) {
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < dirs.length; i++) {
      var c = this.crackedAt(shard.tx + dirs[i][0], shard.ty + dirs[i][1]);
      if (c && !c.broken) return true;
    }
    return false;
  };

  World.prototype.playerInEnergyGate = function (rect) {
    if (!rect) return false;
    for (var i = 0; i < this.energyGates.length; i++) {
      var g = this.energyGates[i];
      if (rectsOverlap(rect, { x: g.tx * T, y: g.ty * T, w: T, h: T })) return true;
    }
    return false;
  };

  World.prototype.pressTimedPlate = function () {
    this.timedGateOpen = true;
    this.timedGatePendingClose = false;
    this.timedTimer = this.timedDuration;
    this.timedPresses++;
    this.timedTickTimer = 0.12;
    this.timedHumTimer = 0.1;
    AudioSys.play('timedPlate');
    for (var i = 0; i < this.energyGates.length; i++) {
      FX.gateBurst(this.energyGates[i].tx * T + 8, this.energyGates[i].ty * T + 8, C.amber);
    }
    if (this.onTimedGate) this.onTimedGate(true);
  };

  World.prototype.solidAt = function (tx, ty) {
    if (tx < 0 || tx >= this.width || ty < 0) return true;
    if (ty >= this.height) return false;
    var ch = this.map[ty][tx];
    if (ch === '#' || ch === 'S') return true;
    if (ch === 'x') {
      var cw = this.crackedAt(tx, ty);
      return !!cw && !cw.broken;
    }
    if (ch === 'E') return !this.timedGateOpen;
    if (ch === 'a' || ch === 'b') return !this.gateOpen[ch];
    if (ch === 'D') return !this.doorsOpened;
    if (ch === 'c') {
      var c = this.crumbleAt(tx, ty);
      return !!c && (c.state === 'idle' || c.state === 'shaking');
    }
    return false;
  };

  World.prototype.oneWayAt = function (tx, ty) {
    if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) return false;
    return this.map[ty][tx] === '=';
  };

  World.prototype.spikeAt = function (tx, ty) {
    if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) return null;
    var ch = this.map[ty][tx];
    return (ch === '^' || ch === 'v' || ch === '<' || ch === '>') ? ch : null;
  };

  World.prototype.tileChar = function (tx, ty) {
    if (ty < 0 || ty >= this.height || tx < 0 || tx >= this.width) return null;
    return this.map[ty][tx];
  };

  World.prototype.playerRect = function (player) {
    return { x: player.x, y: player.y, w: player.w, h: player.h };
  };

  World.prototype._buildDressing = function () {
    this.dressing = [];
    var self = this;
    for (var ad = 0; ad < this.authoredDecor.length; ad++) {
      var au = this.authoredDecor[ad];
      var wallMounted = au.type === 'relief' || au.type === 'chain';
      var soft = au.type === 'rubble' || au.type === 'roots' || au.type === 'puddle';
      var mount = this._mountInfo(au.type, au.tx, au.ty);
      if (wallMounted && !mount.ok) continue;
      if (!wallMounted) {
        var under = this.map[au.ty + 1] ? this.map[au.ty + 1][au.tx] : null;
        if (under !== '#' && under !== '=' && under !== 'c') continue;
      }
      this.dressing.push({
        px: au.tx * T,
        py: (wallMounted ? au.ty : au.ty + 1) * T,
        type: au.type,
        layer: wallMounted ? 'fg' : (soft ? 'bg' : 'fg'),
        seed: au.tx * 17 + au.ty * 31,
        mount: mount.mount,
        anchorY: mount.anchorY
      });
    }

    var special = [];
    for (var ai = 0; ai < this.authoredDecor.length; ai++) {
      special.push({ x: this.authoredDecor[ai].tx, y: this.authoredDecor[ai].ty });
    }
    for (var sy = 0; sy < this.rows.length; sy++) {
      var row = this.rows[sy];
      for (var sx = 0; sx < row.length; sx++) {
        var ch = row[sx];
        if (ch !== '.' && ch !== '#' && ch !== '=') {
          special.push({ x: sx, y: sy });
        }
      }
    }
    function nearSpecial(x, y) {
      for (var i = 0; i < special.length; i++) {
        if (Math.abs(special[i].x - x) <= 2 && Math.abs(special[i].y - y) <= 2) return true;
      }
      return false;
    }

    var placed = [];
    for (var y = 3; y < this.height - 2; y++) {
      for (var x = 2; x < this.width - 2; x++) {
        if (this.map[y][x] !== '#') continue;
        if (this.map[y - 1][x] !== '.' || this.map[y - 2][x] !== '.') continue;
        if (nearSpecial(x, y)) continue;
        var h = Sprites.hash(x, y, this.seed + 31);
        if (h > 0.46) continue;

        var tooClose = false;
        for (var p = 0; p < placed.length; p++) {
          if (Math.abs(placed[p].x - x) < 3 && Math.abs(placed[p].y - y) < 3) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        var wallLeft = this.map[y - 1][x - 1] === '#' && this.map[y - 2][x - 1] === '#';
        var wallRight = this.map[y - 1][x + 1] === '#' && this.map[y - 2][x + 1] === '#';
        var type, layer, py = y * T;
        if (wallLeft || wallRight) {
          type = h < 0.28 ? 'chain' : 'brazier';
          if (type === 'chain' && this.map[y - 4] && this.map[y - 4][x] === '.') {
            py = (y - 4) * T; layer = 'fg';
          } else {
            type = 'brazier'; layer = 'fg';
          }
        } else if (y >= this.height - 4) {
          type = h < 0.16 ? 'puddle' : (h < 0.32 ? 'brazier' : 'rubble');
          layer = type === 'puddle' ? 'bg' : 'fg';
        } else {
          var v = Sprites.hash(x, y, this.seed + 77);
          if (v < 0.30) { type = 'rubble'; layer = 'bg'; }
          else if (v < 0.44) { type = 'crate'; layer = 'fg'; }
          else if (v < 0.58) { type = 'pillar'; layer = 'fg'; }
          else if (v < 0.72) { type = 'roots'; layer = 'bg'; }
          else if (v < 0.86) { type = 'brazier'; layer = 'fg'; }
          else { type = 'arch'; layer = 'fg'; }
        }
        var mount = this._mountInfo(type, x, Math.floor(py / T));
        if ((type === 'relief' || type === 'chain') && !mount.ok) {
          type = 'brazier';
          layer = 'fg';
          py = y * T;
          mount = { ok: true };
        }
        this.dressing.push({
          px: x * T, py: py, type: type, layer: layer, seed: x * 17 + y * 31,
          mount: mount.mount, anchorY: mount.anchorY
        });
        placed.push({ x: x, y: y });
      }
    }
  };

  World.prototype._buildStatics = function () {
    var th = Sprites.getTheme(this.theme);
    var mc = document.createElement('canvas');
    mc.width = this.width * T;
    mc.height = this.height * T;
    this.staticCanvas = mc;
    var g = mc.getContext('2d');
    g.imageSmoothingEnabled = false;

    // Background pillars are drawn behind the tile sheet.
    for (var p = 0; p < this.pillars.length; p++) {
      Sprites.drawPillar(g, this.pillars[p].tx * T, this.pillars[p].ty * T, this.theme, this.seed);
    }
    // Soft dressing sits behind the terrain.
    for (var d0 = 0; d0 < this.dressing.length; d0++) {
      var bgd = this.dressing[d0];
      if (bgd.layer !== 'bg') continue;
      Sprites.drawDressing(g, bgd.type, bgd.px, bgd.py, this.theme, bgd.seed, { mount: bgd.mount, anchorY: bgd.anchorY });
    }

    for (var y = 0; y < this.height; y++) {
      for (var x = 0; x < this.width; x++) {
        var ch = this.map[y][x];
        var px = x * T, py = y * T;
        if (ch === '#') {
          var n = {
            up: this._staticNeighbor(x, y - 1),
            down: this._staticNeighbor(x, y + 1),
            left: this._staticNeighbor(x - 1, y),
            right: this._staticNeighbor(x + 1, y)
          };
          Sprites.drawTile(g, this.theme, px, py, x, y, n, this.seed);
        } else if (ch === '=') {
          Sprites.drawOneWay(g, this.theme, px, py, x, this.seed);
        } else if (ch === '^' || ch === 'v' || ch === '<' || ch === '>') {
          Sprites.drawSpike(g, this.theme, px, py, ch, x, y);
        }
        // Bounce pads stay dynamic so their coil can compress on contact.
      }
    }

    // Authored set dressing in front of the tile sheet but behind gameplay.
    g.globalAlpha = 0.82;
    for (var d1 = 0; d1 < this.dressing.length; d1++) {
      var fgd = this.dressing[d1];
      if (fgd.layer !== 'fg') continue;
      Sprites.drawDressing(g, fgd.type, fgd.px, fgd.py, this.theme, fgd.seed, { mount: fgd.mount, anchorY: fgd.anchorY });
    }
    g.globalAlpha = 1;

    // Border treatment: a dark fractured lip under the world edges.
    g.fillStyle = 'rgba(11,14,26,0.35)';
    for (var bx = 0; bx < this.width * T; bx += 8) {
      if ((bx / 8) % 2 === 0) g.fillRect(bx, this.height * T - 2, 5, 2);
    }
  };

  World.prototype._staticNeighbor = function (x, y) {
    if (y < 0 || y >= this.height || x < 0 || x >= this.width) return y >= this.height ? false : true;
    var ch = this.map[y][x];
    return ch === '#' || ch === 'S' || ch === 'c' || ch === 'D' || ch === 'a' || ch === 'b' || ch === 'x' || ch === 'E';
  };

  World.prototype._findCheckpoint = function () {
    // Authored checkpoints keep assist respawns on the intended route.
    var authored = this.def.checkpoint;
    if (authored && typeof authored.tx === 'number' && typeof authored.ty === 'number') {
      var ax = authored.tx, ay = authored.ty;
      if (ax > 0 && ax < this.width - 1 && ay > 1 && ay < this.height - 1 &&
          this.map[ay][ax] === '.' && this.solidAt(ax, ay + 1)) {
        this.checkpoint = {
          x: ax * T + 4, y: (ay + 1) * T - 13,
          tx: ax, ty: ay, feetY: (ay + 1) * T
        };
        return;
      }
    }

    var mid = Math.floor(this.width / 2);
    var candidates = [];
    for (var off = 0; off < this.width; off++) {
      candidates.push(mid + off);
      if (off > 0) candidates.push(mid - off);
    }
    for (var i = 0; i < candidates.length; i++) {
      var x = candidates[i];
      if (x < 1 || x >= this.width - 1) continue;
      for (var y = 2; y < this.height - 1; y++) {
        if (this.map[y][x] !== '#') continue;
        // need 3 tiles of headroom and a flat 3-wide surface
        var clear = true;
        for (var dy = 1; dy <= 3; dy++) {
          if (this.solidAt(x, y - dy) || this.spikeAt(x, y - dy) || this.oneWayAt(x, y - dy)) clear = false;
        }
        if (!clear) continue;
        if (this.solidAt(x - 1, y - 1) || this.solidAt(x + 1, y - 1)) continue;
        this.checkpoint = {
          x: x * T + 4, y: y * T - 13, tx: x, ty: y - 1, feetY: y * T
        };
        return;
      }
    }
  };

  World.prototype.updatePlatforms = function (dt) {
    this.time += dt;
    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      p.prevX = p.x;
      p.prevY = p.y;
      var span = p.range * 2;
      var cycle = span / p.speed;
      var u = ((this.time / cycle) + p.phase) % 1;
      var offset, vel;
      if (u < 0.5) {
        offset = u * 2 * p.range;
        vel = p.speed;
      } else {
        offset = (1 - u) * 2 * p.range;
        vel = -p.speed;
      }
      if (p.axis === 'x') {
        p.x = p.baseX + offset;
        p.y = p.baseY;
      } else {
        p.x = p.baseX;
        p.y = p.baseY + offset;
      }
      p.dx = p.x - p.prevX;
      p.dy = p.y - p.prevY;
    }
  };

  World.prototype.platformRect = function (p) {
    return { x: p.x, y: p.y, w: p.w, h: p.h };
  };

  World.prototype.update = function (dt, player) {
    var self = this;
    var pr = player ? this.playerRect(player) : null;
    var mantling = !!(player && player.mantling);

    // Bounce pad housings settle even when the courier is elsewhere.
    for (var bpi = 0; bpi < this.pads.length; bpi++) {
      var bp = this.pads[bpi];
      if (bp.cooldown > 0) bp.cooldown = Math.max(0, bp.cooldown - dt);
      if (bp.squash > 0) bp.squash = Math.max(0, bp.squash - dt * 3.4);
    }

    // Updraft whoosh and a quiet periodic gust while the courier is inside.
    if (pr && player && !player.dead) {
      var inVent = this.overlapsVent(pr);
      if (inVent && !this._ventWasIn) {
        AudioSys.play('ventEnter');
        FX.ventBurst(pr.x + pr.w / 2, pr.y + pr.h - 2, this.theme);
      }
      if (inVent) {
        this._ventSfxTimer -= dt;
        if (this._ventSfxTimer <= 0) {
          this._ventSfxTimer = 0.72;
          AudioSys.play('ventLoop');
        }
      } else {
        this._ventSfxTimer = 0;
      }
      this._ventWasIn = inVent;
    } else {
      this._ventWasIn = false;
      this._ventSfxTimer = 0;
    }

    // Gates (open/closed animation + delayed closing so gates never crush).
    ['a', 'b'].forEach(function (c) {
      var target = self.gateOpen[c] ? 1 : 0;
      var d = dt / 0.15;
      if (self.gateProgress[c] < target) self.gateProgress[c] = Math.min(target, self.gateProgress[c] + d);
      else if (self.gateProgress[c] > target) self.gateProgress[c] = Math.max(target, self.gateProgress[c] - d);

      if (self.pendingClose[c]) {
        var clear = true;
        for (var gi = 0; gi < self.gates.length; gi++) {
          var g = self.gates[gi];
          if (g.color !== c) continue;
          var gr = { x: g.tx * T, y: g.ty * T, w: T, h: T };
          if (pr && rectsOverlap(pr, gr)) { clear = false; break; }
        }
        if (clear) {
          self.pendingClose[c] = false;
          self.gateOpen[c] = false;
          for (var gj = 0; gj < self.gates.length; gj++) {
            var g2 = self.gates[gj];
            if (g2.color === c) FX.gateBurst(g2.tx * T + 8, g2.ty * T + 8, c === 'a' ? C.gateA : C.gateB);
          }
        }
      }
    });

    // Pressure plates: latch on entry, releasing visually when the player leaves.
    for (var i = 0; i < this.plates.length; i++) {
      var plate = this.plates[i];
      var px = plate.tx * T;
      var py = plate.ty * T;
      var overlapX = pr && pr.x + pr.w > px + 2 && pr.x < px + 14;
      var standing = pr && !mantling && Math.abs((pr.y + pr.h) - (py + T)) <= 3 && overlapX;
      plate.occupied = !!standing;
      if (plate.occupied && !plate.wasOccupied) {
        this._toggleGate(plate.color);
        FX.switchBurst(px + 8, py + 12, plate.color === 'a' ? C.gateA : C.gateB);
      }
      plate.wasOccupied = plate.occupied;
    }

    // Timed amber circuit. A pressed plate opens every E gate for three
    // seconds; standing on it holds the timer, re-pressing refreshes it.
    var timedOccupied = false;
    for (var ti = 0; ti < this.timedPlates.length; ti++) {
      var tp = this.timedPlates[ti];
      var tpx = tp.tx * T;
      var tpy = tp.ty * T;
      var tOverlap = pr && pr.x + pr.w > tpx + 2 && pr.x < tpx + 14;
      var tStanding = !!(pr && player && !player.dead && !mantling && Math.abs((pr.y + pr.h) - (tpy + T)) <= 3 && tOverlap);
      tp.occupied = tStanding;
      if (tStanding && !tp.wasOccupied) {
        tp.presses++;
        this.pressTimedPlate();
        FX.switchBurst(tpx + 8, tpy + 12, C.amber);
      }
      if (tStanding) timedOccupied = true;
      tp.wasOccupied = tStanding;
    }

    if (this.timedGateOpen) {
      if (timedOccupied) {
        this.timedTimer = this.timedDuration;
        this.timedGatePendingClose = false;
      } else if (!this.timedGatePendingClose) {
        this.timedTimer = Math.max(0, this.timedTimer - dt);
        if (this.timedTimer <= 0) {
          this.timedGatePendingClose = true;
          this.timedTickTimer = 0;
          AudioSys.play('gateWarn');
        }
      }

      if (this.timedGatePendingClose && !this.playerInEnergyGate(pr)) {
        this.timedGateOpen = false;
        this.timedGatePendingClose = false;
        for (var egi = 0; egi < this.energyGates.length; egi++) {
          FX.gateBurst(this.energyGates[egi].tx * T + 8, this.energyGates[egi].ty * T + 8, C.amber);
        }
        AudioSys.play('gateClose');
        if (this.onTimedGate) this.onTimedGate(false);
      }

      this.timedTickTimer -= dt;
      if ((this.timedGatePendingClose || this.timedTimer <= 0.5) && this.timedTickTimer <= 0) {
        this.timedTickTimer = 0.14;
        AudioSys.play('gateTick');
      }
      this.timedHumTimer -= dt;
      if (this.timedHumTimer <= 0) {
        this.timedHumTimer = 0.72;
        AudioSys.play('gateHum');
      }
    } else {
      this.timedTimer = 0;
      if (this.timedGatePendingClose) this.timedGatePendingClose = false;
    }

    var timedTarget = this.timedGateOpen ? 1 : 0;
    var tdelta = dt / 0.15;
    if (this.timedGateProgress < timedTarget) this.timedGateProgress = Math.min(timedTarget, this.timedGateProgress + tdelta);
    else if (this.timedGateProgress > timedTarget) this.timedGateProgress = Math.max(timedTarget, this.timedGateProgress - tdelta);

    // Crumbling blocks.
    for (var ci = 0; ci < this.crumbles.length; ci++) {
      var c = this.crumbles[ci];
      if (c.state === 'idle' || c.state === 'shaking') {
        var feetTile = pr ? Math.floor((pr.y + pr.h + 1) / T) : -1;
        var centerTile = pr ? Math.floor((pr.x + pr.w / 2) / T) : -100;
        var standingOn = pr && pr.y + pr.h <= c.y + 3 && pr.y + pr.h >= c.y - 2 &&
          pr.x + pr.w > c.x + 1 && pr.x < c.x + T - 1 &&
          feetTile === c.ty && centerTile === c.tx && player.onGround;
        if (standingOn) {
          if (c.state === 'idle') c.state = 'shaking';
          c.timer += dt;
          if (c.timer >= 0.45) {
            c.state = 'falling';
            c.timer = 0;
            c.fallVy = 18;
            c.alpha = 1;
            c.respawn = 2.5;
            FX.crumbleDust(c.x + 8, c.y + 4);
            AudioSys.play('crumble');
            FX.shake(1.2);
            if (this.onCrumble) this.onCrumble(c);
          }
        } else if (c.state === 'shaking') {
          c.timer = Math.max(0, c.timer - dt * 3);
          if (c.timer <= 0) c.state = 'idle';
        }
      } else if (c.state === 'falling') {
        c.fallVy += 520 * dt;
        c.fallY += c.fallVy * dt;
        c.alpha -= dt * 1.8;
        c.respawn -= dt;
        if (c.fallY > 60 || c.alpha <= 0) {
          c.state = 'gone';
          c.alpha = 0;
        }
      } else if (c.state === 'gone') {
        c.respawn -= dt;
        if (c.respawn <= 0) {
          var occupied = pr && rectsOverlap(pr, { x: c.x, y: c.y, w: T, h: T });
          if (!occupied) {
            c.state = 'respawn';
            c.alpha = 0.2;
            c.timer = 0.22;
            AudioSys.play('crumbleReset');
          }
        }
      } else if (c.state === 'respawn') {
        c.timer -= dt;
        c.alpha = 0.2 + (1 - Math.max(0, c.timer / 0.22)) * 0.8;
        if (c.timer <= 0) {
          c.state = 'idle';
          c.alpha = 1;
          c.timer = 0;
          c.fallY = 0;
        }
      }
    }

    if (!pr || player.dead) return;

    // Bounce pads: one launch per landing, with a short re-arm cooldown.
    // Horizontal velocity, facing and the dash charge are deliberately left
    // untouched, so a pad is a vertical boost, not a movement reset. A mantle
    // climbs past the pad surface without triggering it.
    if (!mantling) {
      for (var bi = 0; bi < this.pads.length; bi++) {
        var pad = this.pads[bi];
        if (pad.cooldown > 0) continue;
        var feet = pr.y + pr.h;
        var padTop = pad.y;
        var over = pr.x + pr.w > pad.x + 2 && pr.x < pad.x + T - 2;
        if (!over) continue;
        if (Math.abs(feet - padTop) > 2.6) continue;
        if (player.vy < -40 && !player.jumpedThisFrame) continue;
        player.y = padTop - player.h;
        player.vy = -560;
        player.onGround = false;
        player.coyote = 0;
        player.wallCoyote = 0;
        player.ridingPlatform = null;
        player.jumpCut = false;
        player.springLock = 0.55;
        player.resetAirJump();
        player.stretch = 1;
        player.stretchTimer = 0.18;
        pad.cooldown = 0.42;
        pad.squash = 1;
        pad.bounces++;
        FX.springBurst(pad.x + 8, padTop + 2, this.theme);
        FX.shake(1.6);
        AudioSys.play('spring');
        if (this.onBounce) this.onBounce(pad);
      }
    }

    // Pickups.
    for (var si = 0; si < this.shards.length; si++) {
      var sh = this.shards[si];
      if (sh.got) continue;
      var sr = { x: sh.x - 7, y: sh.y - 9, w: 14, h: 18 };
      if (rectsOverlap(pr, sr)) this.collectShard(si, false);
    }
    if (this.keysList) {
      for (var ki = 0; ki < this.keysList.length; ki++) {
        var key = this.keysList[ki];
        if (key.got) continue;
        if (rectsOverlap(pr, { x: key.x - 8, y: key.y - 7, w: 16, h: 14 })) {
          key.got = true;
          this.keys++;
          FX.keyBurst(key.x, key.y);
          AudioSys.play('key');
          if (this.onKey) this.onKey(this.keys);
        }
      }
    }

    // Doors.
    if (!this.doorsOpened) {
      var touch = null;
      var expanded = { x: pr.x - 2, y: pr.y, w: pr.w + 4, h: pr.h };
      for (var di = 0; di < this.doors.length; di++) {
        var d = this.doors[di];
        if (rectsOverlap(expanded, { x: d.tx * T, y: d.ty * T, w: T, h: T })) { touch = d; break; }
      }
      if (touch) {
        if (this.keys >= this.keysRequired) {
          this.keys -= this.keysRequired;
          this.doorsOpened = true;
          var dcenter = this._doorCenter();
          FX.doorBurst(dcenter.x, dcenter.y);
          AudioSys.play('door');
          FX.shake(2);
          if (this.onDoor) this.onDoor();
        } else if (!this._doorDeniedTimer || this._doorDeniedTimer <= 0) {
          this._doorDeniedTimer = 0.8;
          AudioSys.play('denied');
        }
      }
    }
    if (this._doorDeniedTimer > 0) this._doorDeniedTimer -= dt;

    // Exit portal. A mantle already in progress finishes its climb first, so
    // a Web mantle onto the exit ledge lands feet-on-platform before the
    // portal closes the vault.
    if (!this.reachedExit && pr && !mantling) {
      var er = { x: this.exit.cx - 8, y: this.exit.baseY - 24, w: 16, h: 24 };
      if (rectsOverlap(pr, er)) {
        this.reachedExit = true;
        FX.portalBurst(this.exit.cx, this.exit.baseY - 16);
        if (this.onExit) this.onExit();
      }
    }

    // Checkpoint progress is proximity based, so a vertical shaft does not
    // activate a high checkpoint simply because the spawn is to its right.
    if (this.checkpoint && !this.checkpointReached) {
      var cpCx = this.checkpoint.x + 4;
      var cpCy = this.checkpoint.y + 6;
      var pCx = pr.x + pr.w / 2;
      var pCy = pr.y + pr.h / 2;
      if (Math.abs(pCx - cpCx) < 52 && Math.abs(pCy - cpCy) < 56) {
        this.checkpointReached = true;
        if (this.onCheckpoint) this.onCheckpoint();
      }
    }
  };

  World.prototype._toggleGate = function (color) {
    this.gateWanted[color] = !this.gateWanted[color];
    if (this.gateWanted[color]) {
      this.gateOpen[color] = true;
      this.pendingClose[color] = false;
      AudioSys.play('gate');
      for (var i = 0; i < this.gates.length; i++) {
        if (this.gates[i].color === color) FX.gateBurst(this.gates[i].tx * T + 8, this.gates[i].ty * T + 8, color === 'a' ? C.gateA : C.gateB);
      }
    } else {
      // Request a close; it will happen when the courier is clear.
      this.pendingClose[color] = true;
      AudioSys.play('switch');
    }
    if (this.onSwitch) this.onSwitch(color, this.gateWanted[color]);
  };

  World.prototype._doorCenter = function () {
    if (!this.doors.length) return { x: 0, y: 0 };
    var sx = 0, sy = 0;
    for (var i = 0; i < this.doors.length; i++) { sx += this.doors[i].tx; sy += this.doors[i].ty; }
    return { x: (sx / this.doors.length) * T + 8, y: (sy / this.doors.length) * T + 8 };
  };

  World.prototype.collectShard = function (index, silent) {
    var sh = this.shards[index];
    if (!sh || sh.got) return false;
    sh.got = true;
    if (!silent) {
      FX.shardBurst(sh.x, sh.y);
      AudioSys.play('shard');
      if (this.onShard) this.onShard(this.shardCount());
    }
    return true;
  };

  World.prototype.shardCount = function () {
    var n = 0;
    for (var i = 0; i < this.shards.length; i++) if (this.shards[i].got) n++;
    return n;
  };

  World.prototype.setShards = function (n) {
    n = Math.max(0, Math.min(this.shards.length, n | 0));
    for (var i = 0; i < this.shards.length; i++) {
      this.shards[i].got = i < n;
    }
    return this.shardCount();
  };

  World.prototype.isDeadly = function (rect) {
    var x0 = Math.floor((rect.x + 1) / T);
    var x1 = Math.floor((rect.x + rect.w - 1) / T);
    var y0 = Math.floor((rect.y + 1) / T);
    var y1 = Math.floor((rect.y + rect.h - 1) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        var ch = this.spikeAt(tx, ty);
        if (!ch) continue;
        var sx = tx * T, sy = ty * T, hb;
        if (ch === '^') hb = { x: sx + 3, y: sy + 5, w: 10, h: 11 };
        else if (ch === 'v') hb = { x: sx + 3, y: sy, w: 10, h: 11 };
        else if (ch === '<') hb = { x: sx, y: sy + 3, w: 11, h: 10 };
        else hb = { x: sx + 5, y: sy + 3, w: 11, h: 10 };
        if (rectsOverlap(rect, hb)) return true;
      }
    }
    return false;
  };

  World.prototype.outOfBounds = function (player) {
    return player.y > this.height * T + 30 || player.x + player.w < -30 || player.x > this.width * T + 30;
  };

  World.prototype.getCheckpointSpawn = function () {
    if (!this.checkpoint) return this.spawn;
    return {
      x: this.checkpoint.x, y: this.checkpoint.y,
      tx: this.checkpoint.tx, ty: this.checkpoint.ty
    };
  };

  World.prototype.spawnCollides = function () {
    var r = { x: this.spawn.x, y: this.spawn.y, w: 8, h: 13 };
    var x0 = Math.floor(r.x / T), x1 = Math.floor((r.x + r.w - 0.1) / T);
    var y0 = Math.floor(r.y / T), y1 = Math.floor((r.y + r.h - 0.1) / T);
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (this.solidAt(tx, ty)) return true;
      }
    }
    return false;
  };

  /* --------------------------------------------------------------- drawing */
  World.prototype.draw = function (ctx, camera, assist) {
    var camX = Math.round(camera.x);
    var camY = Math.round(camera.y);
    var t = this.time;

    // Static terrain (includes background pillars baked behind tiles).
    ctx.drawImage(this.staticCanvas, -camX, -camY);

    // Updrafts sit over the masonry but behind every solid prop.
    for (var vi = 0; vi < this.vents.length; vi++) {
      var vt = this.vents[vi];
      var belowVent = this.ventAt(vt.tx, vt.ty + 1);
      var solidBelow = this.solidAt(vt.tx, vt.ty + 1);
      Sprites.drawVent(ctx, vt.tx * T - camX, vt.ty * T - camY, this.theme, t, vt.seed, {
        bottom: !belowVent,
        base: !belowVent && solidBelow
      });
    }

    // Cracked masonry is dynamic so it can vanish mid-run.
    for (var cwi = 0; cwi < this.crackedWalls.length; cwi++) {
      var cw = this.crackedWalls[cwi];
      if (!cw.broken) {
        Sprites.drawCrackedWall(ctx, cw.tx * T - camX, cw.ty * T - camY, this.theme, cw.seed, t);
      }
    }

    // Dynamic puzzle architecture.
    for (var gi = 0; gi < this.gates.length; gi++) {
      var g = this.gates[gi];
      Sprites.drawGate(ctx, g.tx * T - camX, g.ty * T - camY,
        g.color === 'a' ? C.gateA : C.gateB, this.gateProgress[g.color], t);
    }
    for (var egi = 0; egi < this.energyGates.length; egi++) {
      var eg = this.energyGates[egi];
      Sprites.drawEnergyGate(ctx, eg.tx * T - camX, eg.ty * T - camY,
        this.timedGateProgress, t, this.timedTimer, this.timedDuration,
        !this.energyGateAt(eg.tx, eg.ty - 1));
    }
    if (!this.doorsOpened) {
      for (var di = 0; di < this.doors.length; di++) {
        var d = this.doors[di];
        var above = this.doorAt(d.tx, d.ty - 1);
        var below = this.doorAt(d.tx, d.ty + 1);
        Sprites.drawDoor(ctx, d.tx * T - camX, d.ty * T - camY, this.theme, !above, !below, t);
      }
    }
    for (var pi = 0; pi < this.plates.length; pi++) {
      var p = this.plates[pi];
      Sprites.drawPlate(ctx, p.tx * T - camX, p.ty * T - camY,
        p.color === 'a' ? C.gateA : C.gateB, p.occupied, t);
    }
    for (var tpi = 0; tpi < this.timedPlates.length; tpi++) {
      var tp = this.timedPlates[tpi];
      Sprites.drawTimedPlate(ctx, tp.tx * T - camX, tp.ty * T - camY,
        tp.occupied, t, this.timedTimer, this.timedDuration);
    }
    for (var ci = 0; ci < this.crumbles.length; ci++) {
      var c = this.crumbles[ci];
      if (c.state === 'gone') {
        // faint respawn ghost markers
        if (c.respawn < 0.35) {
          ctx.globalAlpha = 0.25 + Math.sin(t * 30) * 0.15;
          ctx.strokeStyle = C.mist;
          ctx.strokeRect(Math.round(c.x - camX) + 1.5, Math.round(c.y - camY) + 1.5, 13, 13);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      if (c.state === 'respawn') ctx.globalAlpha = Math.max(0.15, c.alpha);
      var ox = 0, oy = 0;
      if (c.state === 'shaking') {
        ox = Math.round(Math.sin(t * 60 + c.seed * 10) * Math.min(2, c.timer * 3));
        oy = Math.round(Math.cos(t * 55 + c.seed * 8) * Math.min(1.5, c.timer * 3));
      }
      if (c.state === 'falling') { oy = c.fallY; ctx.globalAlpha = Math.max(0, c.alpha); }
      Sprites.drawCrumble(ctx, c.x - camX + ox, c.y - camY + oy, this.theme, c.seed, t, c.state === 'shaking' ? c.timer / 0.45 : 0);
      ctx.globalAlpha = 1;
    }

    // Bounce pads are drawn over the terrain so their brass cap reads.
    for (var bdi = 0; bdi < this.pads.length; bdi++) {
      var pdraw = this.pads[bdi];
      Sprites.drawBouncePad(ctx, pdraw.x - camX, pdraw.y - camY, this.theme, t, pdraw.squash, pdraw.seed);
    }

    // Decorations.
    for (var ti = 0; ti < this.torches.length; ti++) {
      Sprites.drawTorch(ctx, this.torches[ti].tx * T - camX, this.torches[ti].ty * T - camY, this.theme, t, this.torches[ti].phase);
    }
    for (var vi = 0; vi < this.vines.length; vi++) {
      Sprites.drawVine(ctx, this.vines[vi].tx * T - camX, this.vines[vi].ty * T - camY, this.theme, t, this.vines[vi].seed, this.vines[vi].length);
    }
    for (var wi = 0; wi < this.waters.length; wi++) {
      Sprites.drawWater(ctx, this.waters[wi].tx * T - camX, this.waters[wi].ty * T - camY, T, this.theme, t);
    }

    // Background entities.
    for (var shi = 0; shi < this.shards.length; shi++) {
      var sh = this.shards[shi];
      if (!sh.got && !this.shardHidden(sh)) {
        Sprites.drawShard(ctx, sh.x - 8 - camX, sh.y - 8 - camY, t, sh.index * 1.7 + shi, {
          sense: !!this.shardSense
        });
      }
    }
    if (this.keysList) {
      for (var ki = 0; ki < this.keysList.length; ki++) {
        var key = this.keysList[ki];
        if (!key.got) Sprites.drawKey(ctx, key.x - 8 - camX, key.y - 8 - camY, t, this.theme);
      }
    }

    // Exit portal, always active. The last vault gets the oversized finale ring.
    var finalLevel = window.LEVELS ? window.LEVELS.length - 1 : 7;
    Sprites.drawPortal(ctx, this.exit.tx * T - camX, this.exit.ty * T - camY, this.theme, t, this.index === finalLevel ? 'big' : 'normal');

    if (assist && this.checkpoint) {
      this._drawCheckpoint(ctx, camX, camY, t);
    }

    // Moving platforms.
    for (var mi = 0; mi < this.platforms.length; mi++) {
      this._drawPlatform(ctx, this.platforms[mi], camX, camY, t);
    }
  };

  World.prototype._drawCheckpoint = function (ctx, camX, camY, t) {
    var c = this.checkpoint;
    var x = Math.round(c.tx * T - camX);
    var y = Math.round(c.feetY - camY);
    var active = this.checkpointReached;
    ctx.save();
    ctx.globalAlpha = active ? 0.95 : 0.55;
    // small antenna/beacon
    ctx.fillStyle = C.ink;
    ctx.fillRect(x + 5, y - 18, 6, 3);
    ctx.fillStyle = active ? C.cyan : C.steel;
    ctx.fillRect(x + 7, y - 15, 2, 11);
    ctx.fillRect(x + 4, y - 12, 8, 2);
    ctx.fillStyle = active ? C.white : C.mist;
    ctx.fillRect(x + 7, y - 21, 2, 3);
    if (active) {
      ctx.globalCompositeOperation = 'lighter';
      FX.drawOverlayGlow(ctx, x + 8, y - 17, 12, C.cyan, 0.08 + 0.04 * Math.sin(t * 3));
    }
    ctx.restore();
  };

  World.prototype._drawPlatform = function (ctx, p, camX, camY, t) {
    var th = Sprites.getTheme(this.theme);
    var x = Math.round(p.x - camX);
    var y = Math.round(p.y - camY);
    var w = Math.round(p.w);

    // soft shadow / hover glow
    ctx.save();
    var grd = ctx.createRadialGradient(x + w / 2, y + 13, 2, x + w / 2, y + 13, w / 2 + 14);
    grd.addColorStop(0, Sprites.hexToRgba(th.accent, 0.08));
    grd.addColorStop(1, Sprites.hexToRgba(th.accent, 0));
    ctx.fillStyle = grd;
    ctx.fillRect(x - 16, y, w + 32, 32);
    ctx.restore();

    ctx.fillStyle = 'rgba(11,14,26,0.35)';
    ctx.fillRect(x + 2, y + 8, w - 4, 2);
    ctx.fillStyle = C.ink;
    ctx.fillRect(x, y, w, 7);
    ctx.fillStyle = th.tile.base;
    ctx.fillRect(x + 1, y, w - 2, 4);
    ctx.fillStyle = th.accent;
    ctx.fillRect(x + 1, y, w - 2, 1);
    ctx.fillStyle = th.tile.light;
    ctx.fillRect(x + 2, y + 1, w - 4, 1);
    ctx.fillStyle = C.steel;
    ctx.fillRect(x + 4, y + 4, 2, 2);
    ctx.fillRect(x + w - 6, y + 4, 2, 2);
    // Bright rune inlays make moving platforms read instantly against scenery.
    for (var ri = 8; ri < w - 8; ri += 16) {
      var rp = 0.55 + 0.35 * Math.sin(t * 4 + ri * 0.2);
      ctx.fillStyle = C.ink;
      ctx.fillRect(x + ri - 2, y + 2, 5, 3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = Sprites.hexToRgba(th.accent, 0.55 * rp);
      ctx.fillRect(x + ri - 1, y + 3, 3, 1);
      ctx.fillStyle = Sprites.hexToRgba(C.white, 0.7 * rp);
      ctx.fillRect(x + ri, y + 2, 1, 1);
      ctx.restore();
    }

    // hover pods and rune lights
    for (var i = 0; i < w; i += 16) {
      if (i + 16 > w) break;
      var px = x + i + 8;
      var pulse = 0.55 + 0.35 * Math.sin(t * 4 + i);
      ctx.fillStyle = 'rgba(11,14,26,0.6)';
      ctx.fillRect(px - 2, y + 7, 4, 3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = Sprites.hexToRgba(th.accent, 0.55 * pulse);
      ctx.fillRect(px - 2, y + 8, 4, 2);
      ctx.fillStyle = Sprites.hexToRgba(th.accent, 0.2);
      ctx.fillRect(px - 4, y + 9, 8, 6);
      ctx.fillStyle = Sprites.hexToRgba(C.white, 0.7 * pulse);
      ctx.fillRect(px, y + 8, 1, 1);
      ctx.restore();
    }
    // chain/beam hint for vertical movers
    if (p.axis === 'y') {
      ctx.fillStyle = Sprites.hexToRgba(th.rim, 0.16);
      ctx.fillRect(x + w / 2 - 1, Math.max(0, y - 40), 1, 32);
    }
  };

  World.TILE = T;
  window.World = World;
})();
