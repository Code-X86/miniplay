/* SHARDWALK - boot, fixed-step loop, save data, flow and debug API. */
(function () {
  'use strict';

  var W = 480, H = 270, STEP = 1 / 60;
  var SAVE_KEY = 'shardwalk.save.v1';
  var LEVELS = window.LEVELS;
  var C = Sprites.COLORS;
  var SECRET_WORD = ['KeyT', 'KeyE', 'KeyR', 'KeyC', 'KeyE', 'KeyS'];
  var SECRET_KEYS = { KeyT: true, KeyE: true, KeyR: true, KeyC: true, KeyS: true };
  var IGNORE_KEYS = {
    ShiftLeft: true, ShiftRight: true, ControlLeft: true, ControlRight: true,
    AltLeft: true, AltRight: true, MetaLeft: true, MetaRight: true, CapsLock: true
  };
  var SECRET_WINDOW = 2.5;
  var SECRET_GAP = 1.15;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  function defaultSave() {
    return {
      version: 3,
      unlocked: 1,
      completed: {},
      bestTimes: {},
      medals: {},
      shards: {},
      abilities: { web: false, blink: false, pulse: false },
      secrets: { gold: false, sense: false, infinite: false },
      deaths: 0,
      runs: 0,
      settings: {
        music: true,
        sfx: true,
        shake: true,
        scanlines: true,
        assist: false,
        muted: false
      }
    };
  }

  function loadSave() {
    var out = defaultSave();
    var raw;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return out; }
    if (!raw) return out;
    var s;
    try { s = JSON.parse(raw); } catch (e) { return out; }
    if (!s || typeof s !== 'object') return out;
    if (typeof s.unlocked === 'number') out.unlocked = clamp(Math.floor(s.unlocked), 1, LEVELS.length);
    if (s.completed && typeof s.completed === 'object') {
      for (var i = 0; i < LEVELS.length; i++) {
        if (s.completed[LEVELS[i].id] === true) out.completed[LEVELS[i].id] = true;
      }
    }
    // Migration: old profiles could only unlock eight vaults. A profile that
    // cleared the old final vault now unlocks the first vault of the new act.
    for (var ci = 0; ci < LEVELS.length; ci++) {
      if (out.completed[LEVELS[ci].id] && ci + 2 > out.unlocked) out.unlocked = ci + 2;
    }
    out.unlocked = clamp(out.unlocked, 1, LEVELS.length);

    // Abilities are permanent unlocks, never per-attempt charges. Existing
    // saves derive them from level metadata: clearing a vault grants the
    // ability named by its unlocks field, and any open or cleared vault grants every
    // ability it lists, so a save parked on The Cistern always owns WEB and a
    // save that reached any later all-ability vault owns all three.
    var ab = { web: false, blink: false, pulse: false };
    if (s.abilities && typeof s.abilities === 'object') {
      ab.web = s.abilities.web === true;
      ab.blink = s.abilities.blink === true;
      ab.pulse = s.abilities.pulse === true;
    }
    for (var ai = 0; ai < LEVELS.length; ai++) {
      var adef = LEVELS[ai];
      var cleared = !!out.completed[adef.id];
      if (cleared && adef.unlocks && adef.unlocks in ab) ab[adef.unlocks] = true;
      if ((cleared || out.unlocked > ai) && adef.abilities) {
        for (var aj = 0; aj < adef.abilities.length; aj++) {
          if (adef.abilities[aj] in ab) ab[adef.abilities[aj]] = true;
        }
      }
    }
    out.abilities = ab;
    if (s.bestTimes && typeof s.bestTimes === 'object') {
      for (var bi = 0; bi < LEVELS.length; bi++) {
        var id = LEVELS[bi].id;
        if (typeof s.bestTimes[id] === 'number' && isFinite(s.bestTimes[id]) && s.bestTimes[id] >= 0) {
          out.bestTimes[id] = s.bestTimes[id];
        }
      }
    }
    if (s.medals && typeof s.medals === 'object') {
      for (var mi = 0; mi < LEVELS.length; mi++) {
        var mid = LEVELS[mi].id;
        var med = s.medals[mid];
        if (med === 'gold' || med === 'silver' || med === 'bronze' || med === 'assist') out.medals[mid] = med;
      }
    }
    if (s.shards && typeof s.shards === 'object') {
      for (var si = 0; si < LEVELS.length; si++) {
        var sid = LEVELS[si].id;
        var arr = s.shards[sid];
        if (Array.isArray(arr)) {
          out.shards[sid] = [!!arr[0], !!arr[1], !!arr[2]];
        }
      }
    }
    if (s.secrets && typeof s.secrets === 'object') {
      out.secrets.gold = s.secrets.gold === true;
      out.secrets.sense = s.secrets.sense === true;
      out.secrets.infinite = s.secrets.infinite === true;
    }
    if (typeof s.deaths === 'number' && isFinite(s.deaths)) out.deaths = Math.max(0, Math.floor(s.deaths));
    if (typeof s.runs === 'number' && isFinite(s.runs)) out.runs = Math.max(0, Math.floor(s.runs));
    if (s.settings && typeof s.settings === 'object') {
      var keys = ['music', 'sfx', 'shake', 'scanlines', 'assist', 'muted'];
      for (var k = 0; k < keys.length; k++) {
        if (typeof s.settings[keys[k]] === 'boolean') out.settings[keys[k]] = s.settings[keys[k]];
      }
    }
    return out;
  }

  function Game() {
    var self = this;
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.save = loadSave();
    this.settings = this.save.settings;
    this.input = new Input(this.canvas);
    this.screen = 'title';
    this.mode = 'campaign';
    this.selectMode = 'campaign';
    this.levelIndex = 0;
    this.abilities = new window.Abilities(this);
    this.world = null;
    this.player = null;
    this.camera = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.time = 0;
    this.deaths = 0;
    this.dying = false;
    this.deathTimer = 0;
    this.hitstop = 0;
    this.paused = false;
    this.assistCheckpointReached = false;
    this.results = null;
    this.optionsReturn = 'title';
    this.chestReturn = 'title';
    this.secretIndex = 0;
    this.secretStart = 0;
    this.secretLast = 0;
    this.bgTheme = 'title';
    this.currentTrack = 'title';
    this.shotMode = false;
    this.scripted = false;
    this.readyDone = false;
    this.acc = 0;
    this.last = 0;
    this.raf = null;
    this.simTick = 0;
    this.interp = null;
    this.shakeTick = -1;
    this.shakeOffset = { x: 0, y: 0 };
    this._previewTheme = null;
    this._levelErrors = [];
    this._readyPromise = new Promise(function (resolve) { self._resolveReady = resolve; });

    this.input.onFirstGesture = function () { self.unlockAudio(); };
    this.input.onBlur = function () {
      self.input.clear();
      if (!self.shotMode && !self.scripted && self.screen === 'level' && !self.paused && !self.dying) self.pause();
    };
    this.input.onKey = function () {};
    this.input.onChar = function (code) { return self.handleSecretKey(code); };

    this.bindPointer();
    this.applySettings();

    var params = new URLSearchParams(window.location.search);
    this.shotMode = params.get('shot') === '1';
    if (this.shotMode) document.body.classList.add('shot');
    // Guarantee at least one valid background before any screen branch below.
    this.setBackgroundTheme('title');
    var requested = params.get('screen');
    var levelId = params.get('level');
    var requestedMode = params.get('mode') === 'time' ? 'time' : 'campaign';

    if (levelId && window.LEVEL_BY_ID[levelId]) {
      try {
        this.startLevel(window.LEVELS.indexOf(window.LEVEL_BY_ID[levelId]), requestedMode);
      } catch (err) {
        this.startLevel(0, requestedMode);
      }
    } else if (requested === 'select') {
      this.openSelect('campaign');
    } else if (requested === 'options') {
      this.openOptions('title');
    } else {
      this.screen = 'title';
      UI.prepareTitle();
      this.setBackgroundTheme('title');
      AudioSys.setTrack('title');
    }

    this.setMutedUI();
    this._frame = function (now) { self.loop(now); };
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._frame);

    this.installARK();
  }

  Game.prototype.applySettings = function () {
    var s = this.save.settings;
    AudioSys.setSettings(s);
    AudioSys.setMuted(!!s.muted);
    FX.setShakeEnabled(s.shake);
    document.body.dataset.assist = s.assist ? '1' : '0';
  };

  Game.prototype.setMutedUI = function () {
    if (this.settings.muted) document.body.dataset.muted = '1';
    else document.body.dataset.muted = '0';
  };

  Game.prototype.unlockAudio = function () {
    AudioSys.unlock();
    this.applySettings();
    AudioSys.setTrack(this.currentTrack);
    var hint = document.getElementById('boot-hint');
    if (hint) hint.classList.add('hidden');
  };

  Game.prototype.saveNow = function () {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) {}
  };

  Game.prototype.bindPointer = function () {
    var self = this;
    // input.js owns the canvas pointer state; menus still click through it.
    this.input.onPointerMove = function (x, y) {
      UI.mouseX = x;
      UI.mouseY = y;
    };
    this.input.onPointerLeave = function () {
      UI.mouseX = -1000;
      UI.mouseY = -1000;
    };
    this.input.onPointerDown = function (x, y, button) {
      if (button !== 0) return;
      self.unlockAudio();
      UI.mouseX = x;
      UI.mouseY = y;
      UI.handleClick(self, x, y);
    };
  };

  /* --------------------------------------------------------- secret cache */
  Game.prototype.resetSecret = function () {
    this.secretIndex = 0;
    this.secretStart = 0;
    this.secretLast = 0;
  };

  /* Menu-only rolling word. Returns true when the key belongs to the sequence
     so input.js can swallow its normal menu mapping (notably S = down). */
  Game.prototype.handleSecretKey = function (code) {
    if (IGNORE_KEYS[code]) return false;
    if (this.screen !== 'title' && this.screen !== 'select') {
      this.resetSecret();
      return false;
    }
    if (!SECRET_KEYS[code]) {
      if (this.secretIndex > 0) {
        if (this.secretIndex >= 2) AudioSys.play('secretDeny');
        this.resetSecret();
      }
      return false;
    }
    var expected = SECRET_WORD[this.secretIndex];
    if (code !== expected) {
      if (this.secretIndex >= 2) AudioSys.play('secretDeny');
      this.secretIndex = code === SECRET_WORD[0] ? 1 : 0;
      this.secretStart = this.secretIndex ? performance.now() / 1000 : 0;
      this.secretLast = this.secretIndex ? this.secretStart : 0;
      return this.secretIndex > 0;
    }
    var now = performance.now() / 1000;
    if (this.secretIndex === 0) {
      this.secretStart = now;
    } else if (now - this.secretLast > SECRET_GAP || now - this.secretStart > SECRET_WINDOW) {
      // Too slow to be one word: start over from this key if it is a T.
      this.secretIndex = code === SECRET_WORD[0] ? 1 : 0;
      this.secretStart = this.secretIndex ? now : 0;
      this.secretLast = this.secretIndex ? now : 0;
      return this.secretIndex > 0;
    }
    this.secretLast = now;
    this.secretIndex++;
    if (this.secretIndex >= SECRET_WORD.length) {
      this.resetSecret();
      this.openChest();
    }
    return true;
  };

  Game.prototype.openChest = function () {
    if (this.screen !== 'title' && this.screen !== 'select') return false;
    this.chestReturn = this.screen;
    this.screen = 'chest';
    this.paused = false;
    this.input.clear();
    UI.prepareChest(this);
    AudioSys.play('secret');
    return true;
  };

  Game.prototype.closeChest = function () {
    if (this.screen !== 'chest' || UI.chestClosing) return false;
    UI.chestClosing = true;
    AudioSys.play('back');
    return true;
  };

  Game.prototype.finishChestClose = function () {
    if (this.screen !== 'chest') return;
    var back = this.chestReturn === 'select' ? 'select' : 'title';
    this.screen = back;
    this.paused = false;
    this.resetSecret();
    if (back === 'select') {
      AudioSys.setTrack('title');
      this.currentTrack = 'title';
    }
    this.updateCursorMode();
  };

  Game.prototype.cacheApplied = function () {
    var a = this.save.abilities || {};
    return (this.save.unlocked || 1) >= LEVELS.length && !!(a.web && a.blink && a.pulse);
  };

  Game.prototype.applyCacheKey = function () {
    this.save.unlocked = LEVELS.length;
    this.save.abilities = { web: true, blink: true, pulse: true };
    this.abilities.configure();
    this.abilities.reset(false);
    this.saveNow();
    AudioSys.play('key');
  };

  Game.prototype.toggleSecret = function (key) {
    if (!this.save.secrets || !(key in this.save.secrets)) return false;
    this.save.secrets[key] = !this.save.secrets[key];
    if (key === 'sense' && this.world) this.world.shardSense = !!this.save.secrets.sense;
    this.saveNow();
    return true;
  };

  Game.prototype.updateCursorMode = function () {
    var aiming = this.screen === 'level' && !this.paused && this.abilities &&
      this.abilities.isAvailable('web');
    if (aiming) document.body.classList.add('cursor-aim');
    else document.body.classList.remove('cursor-aim');
  };

  Game.prototype.setBackgroundTheme = function (theme, index) {
    this.bgTheme = theme;
    var seed = 1 + (index == null ? 7 : index) * 97;
    if (this.shotMode) seed = 41 + (index == null ? 0 : index) * 13;
    FX.init(theme, seed, this.shotMode);
  };

  Game.prototype.previewLevel = function (index) {
    if (!window.LEVELS[index]) return;
    var theme = window.LEVELS[index].theme;
    AudioSys.setTrack('title');
    if (this.screen === 'select' && (theme !== this.bgTheme || this._previewTheme !== theme)) {
      this._previewTheme = theme;
      this.setBackgroundTheme(theme, index + 4);
    }
  };

  /* ------------------------------------------------------------- screen flow */
  Game.prototype.goTitle = function () {
    this.screen = 'title';
    this.resetSecret();
    this.paused = false;
    this.dying = false;
    this.hitstop = 0;
    this.world = null;
    this.player = null;
    this.results = null;
    this.levelIndex = 0;
    UI.prepareTitle();
    this.setBackgroundTheme('title');
    this.currentTrack = 'title';
    AudioSys.setTrack('title');
    this.applySettings();
    this.updateCursorMode();
  };

  Game.prototype.openSelect = function (mode) {
    this.selectMode = mode === 'time' ? 'time' : 'campaign';
    this.screen = 'select';
    this.resetSecret();
    this.paused = false;
    this.dying = false;
    this.world = null;
    this.player = null;
    this.results = null;
    this._previewTheme = null;
    UI.prepareSelect(this, this.selectMode);
    AudioSys.setTrack('title');
    this.currentTrack = 'title';
    this.updateCursorMode();
  };

  Game.prototype.openOptions = function (returnTo) {
    if (returnTo !== 'pause') returnTo = returnTo === 'select' ? 'select' : 'title';
    if (returnTo === 'pause' && !this.world) returnTo = 'title';
    this.optionsReturn = returnTo;
    this.screen = 'options';
    this.resetSecret();
    if (returnTo === 'pause') {
      this.paused = true;
      AudioSys.setTrack(LEVELS[this.levelIndex].theme);
      this.currentTrack = LEVELS[this.levelIndex].theme;
    } else {
      AudioSys.setTrack(this.currentTrack === 'title' ? 'title' : this.currentTrack);
    }
    UI.prepareOptions();
    this.updateCursorMode();
  };

  Game.prototype.closeOptions = function () {
    if (this.optionsReturn === 'pause' && this.world) {
      this.screen = 'level';
      this.paused = true;
      UI.preparePause();
      AudioSys.setTrack(LEVELS[this.levelIndex].theme);
      this.currentTrack = LEVELS[this.levelIndex].theme;
    } else if (this.optionsReturn === 'select') {
      this.screen = 'select';
      UI.prepareSelect(this, this.selectMode);
      AudioSys.setTrack('title');
      this.currentTrack = 'title';
    } else {
      this.goTitle();
    }
    this.updateCursorMode();
  };

  Game.prototype.pause = function () {
    if (this.screen !== 'level' || this.paused) return;
    this.paused = true;
    UI.preparePause();
    AudioSys.play('pause');
    this.updateCursorMode();
  };

  Game.prototype.resume = function () {
    if (this.screen !== 'level' || !this.paused) return;
    this.paused = false;
    this.input.clear();
    AudioSys.play('back');
    this.updateCursorMode();
  };

  Game.prototype.abortToSelect = function () {
    AudioSys.play('back');
    this.openSelect(this.mode);
  };

  Game.prototype.startLevel = function (index, mode) {
    if (index < 0 || index >= LEVELS.length) return false;
    this.levelIndex = index;
    this.mode = mode === 'time' ? 'time' : 'campaign';
    this.screen = 'level';
    this.resetSecret();
    this.paused = false;
    this.dying = false;
    this.hitstop = 0;
    this.deathTimer = 0;
    this.time = 0;
    this.deaths = 0;
    this.assistCheckpointReached = false;
    this.results = null;

    var def = LEVELS[index];
    var world;
    try {
      world = new World(def, index);
    } catch (err) {
      this._levelErrors.push(err.stack || err.message);
      throw err;
    }
    this.world = world;
    world.shardSense = !!this.save.secrets.sense;
    this.player = new Player(world, world.spawn);
    this.wireLevel();
    this.abilities.beginLevel();
    this.applySettings();
    this.currentTrack = def.theme;
    AudioSys.setTrack(def.theme);
    FX.init(def.theme, world.seed, this.shotMode);
    this.snapCamera();
    document.body.dataset.assist = this.save.settings.assist ? '1' : '0';
    this.updateCursorMode();
    return true;
  };

  Game.prototype.wireLevel = function () {
    var self = this;
    var world = this.world;
    var player = this.player;
    var id = LEVELS[this.levelIndex].id;
    world.onShard = function () {
      var arr = self.save.shards[id] || [false, false, false];
      for (var i = 0; i < world.shards.length; i++) {
        if (world.shards[i].got) arr[i] = true;
      }
      self.save.shards[id] = arr;
      self.saveNow();
    };
    world.onCheckpoint = function () {
      if (self.save.settings.assist && self.mode === 'campaign') {
        self.assistCheckpointReached = true;
        FX.checkpointBurst(world.checkpoint.x, world.checkpoint.feetY - 10);
        AudioSys.play('checkpoint');
      }
    };
    world.onExit = function () { self.winLevel(); };
    world.onDoor = function () { self.saveNow(); };
    player.onDeath = function () { self.killPlayer(); };
    player.onLand = function (impact) {
      if (impact > 300 && self.screen === 'level' && !self.dying) {
        self.hitstop = Math.max(self.hitstop, 0.018);
      }
    };
    world.onCrack = function () {
      if (self.screen === 'level' && !self.dying) {
        self.hitstop = Math.max(self.hitstop, 0.055);
      }
    };
  };

  Game.prototype.playLevel = function (index, mode) {
    AudioSys.play('select');
    this.startLevel(index, mode);
  };

  Game.prototype.restartLevel = function () {
    if (!window.LEVELS[this.levelIndex]) return;
    AudioSys.play('select');
    this.startLevel(this.levelIndex, this.mode);
  };

  Game.prototype.respawn = function (fromDeath) {
    var def = LEVELS[this.levelIndex];
    var world = new World(def, this.levelIndex);
    var useCheckpoint = this.save.settings.assist && this.mode === 'campaign' && this.assistCheckpointReached && world.checkpoint;
    var spawn = useCheckpoint ? world.getCheckpointSpawn() : world.spawn;
    world.checkpointReached = !!(useCheckpoint || this.assistCheckpointReached);
    world.shardSense = !!this.save.secrets.sense;
    this.world = world;
    this.player = new Player(world, spawn);
    this.wireLevel();
    this.abilities.reset(true);
    this.time = 0;
    this.dying = false;
    this.deathTimer = 0;
    this.hitstop = 0;
    this.paused = false;
    this.snapCamera();
    FX.flash(C.cyan, 0.12, 0.12);
    document.body.dataset.assist = this.save.settings.assist ? '1' : '0';
    this.updateCursorMode();
  };

  Game.prototype.killPlayer = function () {
    if (this.screen !== 'level' || this.dying || !this.player) return;
    if (this.paused) this.paused = false;
    this.dying = true;
    this.hitstop = 0.28;
    this.deathTimer = 0.22;
    this.time = 0;
    this.deaths++;
    this.save.deaths = (this.save.deaths || 0) + 1;
    this.saveNow();
    var px = this.player.x + this.player.w / 2;
    var py = this.player.y + this.player.h / 2;
    if (this.player.cancelMantle) this.player.cancelMantle();
    this.player.dead = true;
    FX.deathBurst(px, py);
    FX.hitstop(0.28);
    FX.flash(C.white, 0.6, 0.1);
    FX.shake(5);
    AudioSys.play('death');
  };

  Game.prototype.winLevel = function () {
    if (this.screen !== 'level' || !this.world || this.dying) return false;
    var index = this.levelIndex;
    var def = LEVELS[index];
    var id = def.id;
    var time = this.time;
    var shards = this.world.shardCount();
    var prevBest = this.save.bestTimes[id];
    var newBest = prevBest == null || time < prevBest;
    var assist = !!this.save.settings.assist;
    var medal = assist ? null : this.medalForTime(def, time);
    var rank = { gold: 4, silver: 3, bronze: 2, assist: 1 };
    var oldMedal = this.save.medals[id];

    var firstClear = !this.save.completed[id];
    var abilityUnlocked = null;
    if (newBest) this.save.bestTimes[id] = time;
    this.save.completed[id] = true;
    if (firstClear && this.mode === 'campaign' && def.unlocks &&
        this.save.abilities && this.save.abilities[def.unlocks] !== true) {
      this.save.abilities[def.unlocks] = true;
      abilityUnlocked = def.unlocks;
    }
    var arr = this.save.shards[id] || [false, false, false];
    for (var i = 0; i < this.world.shards.length; i++) if (this.world.shards[i].got) arr[i] = true;
    this.save.shards[id] = arr;
    if (assist) {
      if (!oldMedal || rank[oldMedal] == null) this.save.medals[id] = 'assist';
    } else if (medal) {
      if (!oldMedal || (rank[medal] || 0) > (rank[oldMedal] || 0)) this.save.medals[id] = medal;
    }
    this.save.runs = (this.save.runs || 0) + 1;
    if (this.mode === 'campaign') {
      this.save.unlocked = clamp(Math.max(this.save.unlocked, index + 2), 1, LEVELS.length);
    }
    this.saveNow();

    var nextIndex = index + 1 < LEVELS.length ? index + 1 : null;
    if (nextIndex != null && this.mode === 'time' && nextIndex + 1 > this.save.unlocked) nextIndex = null;

    this.results = {
      levelName: def.name,
      time: time,
      best: this.save.bestTimes[id],
      shards: shards,
      medal: medal,
      assist: assist,
      newBest: newBest,
      abilityUnlocked: abilityUnlocked,
      nextIndex: nextIndex,
      mode: this.mode
    };
    this.screen = 'results';
    this.paused = false;
    this.dying = false;
    this.player.dead = false;
    UI.prepareResults(this);
    AudioSys.play('win');
    AudioSys.setTrack(def.theme);
    this.currentTrack = def.theme;
    FX.portalBurst(this.world.exit.cx, this.world.exit.baseY - 16);
    FX.flash(C.cyan, 0.25, 0.25);
    this.updateCursorMode();
    return true;
  };

  Game.prototype.medalForTime = function (def, time) {
    var m = def.medalTimes;
    if (!m) return null;
    if (time <= m.gold) return 'gold';
    if (time <= m.silver) return 'silver';
    if (time <= m.bronze) return 'bronze';
    return null;
  };

  Game.prototype.resultsNext = function () {
    if (!this.results) return;
    var ni = this.results.nextIndex;
    if (ni == null) {
      AudioSys.play('denied');
      return;
    }
    this.playLevel(ni, this.mode);
  };

  Game.prototype.resultsRetry = function () {
    this.playLevel(this.levelIndex, this.mode);
  };

  Game.prototype.resultsLevels = function () {
    this.abortToSelect();
  };

  Game.prototype.toggleSetting = function (key) {
    if (!(key in this.save.settings)) return;
    this.save.settings[key] = !this.save.settings[key];
    this.applySettings();
    if (key === 'assist') document.body.dataset.assist = this.save.settings.assist ? '1' : '0';
    this.saveNow();
  };

  Game.prototype.toggleMute = function () {
    this.save.settings.muted = !this.save.settings.muted;
    AudioSys.setMuted(this.save.settings.muted);
    this.saveNow();
    this.setMutedUI();
    if (!this.save.settings.muted) AudioSys.play('select');
  };

  Game.prototype.toggleFullscreen = function () {
    try {
      if (!document.fullscreenElement) {
        var p = document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(function () {});
      } else {
        var q = document.exitFullscreen();
        if (q && q.catch) q.catch(function () {});
      }
    } catch (e) {}
  };

  Game.prototype.resetProgress = function () {
    this.save = defaultSave();
    this.settings = this.save.settings;
    if (this.world) this.world.shardSense = false;
    this.abilities.configure();
    this.abilities.reset(false);
    this.saveNow();
    this.applySettings();
    this.setMutedUI();
    this.updateCursorMode();
    UI.setNotice('PROGRESS CLEARED', 2);
  };

  Game.prototype.isLevelUnlocked = function (index) {
    return index < (this.save.unlocked || 1);
  };

  Game.prototype.isLevelCompleted = function (index) {
    return !!this.save.completed[LEVELS[index].id];
  };

  Game.prototype.getLevels = function () {
    var list = [];
    for (var i = 0; i < LEVELS.length; i++) {
      var L = LEVELS[i];
      var shards = this.save.shards[L.id] || [false, false, false];
      var able = [];
      var defs = window.Abilities.DEFS;
      if (L.abilities) {
        for (var a = 0; a < L.abilities.length; a++) {
          var aid = L.abilities[a];
          able.push({
            id: aid,
            name: defs[aid].name,
            charges: defs[aid].charges,
            control: defs[aid].control,
            owned: !!(this.save.abilities && this.save.abilities[aid])
          });
        }
      }
      list.push({
        id: L.id,
        name: L.name,
        theme: L.theme,
        completed: !!this.save.completed[L.id],
        bestTime: this.save.bestTimes[L.id] == null ? null : this.save.bestTimes[L.id],
        medal: this.save.medals[L.id] || null,
        shards: [!!shards[0], !!shards[1], !!shards[2]],
        abilities: able,
        unlocks: L.unlocks || null,
        requires: L.requires || null,
        locked: !this.isLevelUnlocked(i),
        index: i
      });
    }
    return list;
  };

  /* --------------------------------------------------------------- camera */
  /* Desired look-ahead offset from the player's centre. The camera eases a
     separate smoothed copy (this.look) toward it so that landing, turning or
     dashing does not jerk the framing. */
  Game.prototype.cameraLook = function () {
    var player = this.player;
    if (!player) return { x: 0, y: 0 };
    return {
      x: player.facing * 24 + clamp(player.vx * 0.10, -18, 18),
      y: 4 + clamp(player.vy * 0.055, -14, 20)
    };
  };

  Game.prototype.cameraTarget = function (look) {
    var player = this.player;
    if (!player) return { x: 0, y: 0 };
    look = look || this.cameraLook();
    var maxX = Math.max(0, this.world.width * 16 - W);
    var maxY = Math.max(0, this.world.height * 16 - H);
    var tx = player.x + player.w / 2 - W / 2 + look.x;
    var ty = player.y + player.h / 2 - H / 2 + look.y;
    return { x: clamp(tx, 0, maxX), y: clamp(ty, 0, maxY) };
  };

  Game.prototype.snapCamera = function () {
    var want = this.cameraLook();
    this.look.x = want.x;
    this.look.y = want.y;
    var t = this.cameraTarget(this.look);
    this.camera.x = t.x;
    this.camera.y = t.y;
    this.resetInterp();
  };

  Game.prototype.updateCamera = function (dt) {
    if (!this.player) return;
    var want = this.cameraLook();
    var lx = 1 - Math.exp(-dt * 6);
    var ly = 1 - Math.exp(-dt * 6.5);
    this.look.x += (want.x - this.look.x) * lx;
    this.look.y += (want.y - this.look.y) * ly;
    var t = this.cameraTarget(this.look);
    var kx = 1 - Math.exp(-dt * 7.5);
    var ky = 1 - Math.exp(-dt * 9);
    this.camera.x += (t.x - this.camera.x) * kx;
    this.camera.y += (t.y - this.camera.y) * ky;
    var maxX = Math.max(0, this.world.width * 16 - W);
    var maxY = Math.max(0, this.world.height * 16 - H);
    this.camera.x = clamp(this.camera.x, 0, maxX);
    this.camera.y = clamp(this.camera.y, 0, maxY);
  };

  /* ---------------------------------------------------------- interpolation */
  /* The simulation runs at a fixed 60 Hz. Rendering blends the player, camera
     and moving platforms between the previous and current step by the
     accumulator remainder, so motion stays even on displays faster than 60 Hz.
     Interpolated values are written only for the duration of a render and are
     always restored, so the simulation state never sees them. */
  Game.prototype.captureInterp = function () {
    var s = this.interp;
    if (!s) s = this.interp = { plats: [], cur: [] };
    s.tick = this.simTick;
    s.screen = this.screen;
    s.world = this.world;
    s.player = this.player;
    s.cx = this.camera.x;
    s.cy = this.camera.y;
    if (this.player) {
      s.px = this.player.x;
      s.py = this.player.y;
    }
    s.plats.length = 0;
    if (this.world) {
      var list = this.world.platforms;
      for (var i = 0; i < list.length; i++) s.plats.push(list[i].x, list[i].y);
    }
  };

  // Teleports, respawns and level loads draw the current state with no blend.
  Game.prototype.resetInterp = function () {
    if (this.interp) this.interp.tick = -1;
  };

  // A player-only jump (BLINK) keeps the camera blend but not the player's.
  Game.prototype.syncInterpPlayer = function () {
    var s = this.interp;
    if (!s || !this.player) return;
    s.px = this.player.x;
    s.py = this.player.y;
  };

  Game.prototype.applyInterp = function (alpha) {
    var s = this.interp;
    if (!s || !(alpha < 1) || s.tick !== this.simTick - 1) return false;
    if (this.screen !== 'level' || s.screen !== 'level' || this.paused) return false;
    if (s.world !== this.world || s.player !== this.player || !this.world) return false;
    var cur = s.cur;
    var player = this.player;
    var plats = this.world.platforms;
    cur.length = 0;
    cur.push(this.camera.x, this.camera.y);
    this.camera.x = s.cx + (this.camera.x - s.cx) * alpha;
    this.camera.y = s.cy + (this.camera.y - s.cy) * alpha;
    if (player) {
      cur.push(player.x, player.y);
      // Anything faster than two tiles per step is a teleport, not motion.
      if (Math.abs(player.x - s.px) < 32 && Math.abs(player.y - s.py) < 32) {
        player.x = s.px + (player.x - s.px) * alpha;
        player.y = s.py + (player.y - s.py) * alpha;
      }
    }
    if (s.plats.length === plats.length * 2) {
      for (var i = 0; i < plats.length; i++) {
        var p = plats[i];
        cur.push(p.x, p.y);
        p.x = s.plats[i * 2] + (p.x - s.plats[i * 2]) * alpha;
        p.y = s.plats[i * 2 + 1] + (p.y - s.plats[i * 2 + 1]) * alpha;
      }
    }
    return true;
  };

  Game.prototype.restoreInterp = function () {
    var cur = this.interp.cur;
    var k = 0;
    this.camera.x = cur[k++];
    this.camera.y = cur[k++];
    if (this.player) {
      this.player.x = cur[k++];
      this.player.y = cur[k++];
    }
    var plats = this.world.platforms;
    for (var i = 0; i < plats.length && k < cur.length; i++) {
      plats[i].x = cur[k++];
      plats[i].y = cur[k++];
    }
  };

  /* --------------------------------------------------------------- stepping */
  Game.prototype.step = function (dt) {
    var input = this.input;
    this.simTick++;

    if (input.wasPressed('mute')) this.toggleMute();
    if (input.wasPressed('fullscreen')) this.toggleFullscreen();

    if (this.screen === 'level') {
      if (!this.dying && input.wasPressed('restart')) {
        this.restartLevel();
        input.endStep(dt);
        return;
      }
      if (!this.dying && input.wasPressed('pause')) {
        if (this.paused) this.resume();
        else this.pause();
        input.endStep(dt);
        return;
      }
    }

    if (this.screen === 'title') {
      UI.updateTitle(this, input);
      FX.update(dt, { x: 0, y: 0 });
    } else if (this.screen === 'chest') {
      UI.updateChest(this, input, dt);
    } else if (this.screen === 'select') {
      UI.updateSelect(this, input);
      FX.update(dt, { x: 0, y: 0 });
    } else if (this.screen === 'options') {
      UI.updateOptions(this, input);
      if (this.optionsReturn !== 'pause') FX.update(dt, { x: 0, y: 0 });
    } else if (this.screen === 'results') {
      UI.updateResults(this, input);
      FX.update(dt, this.camera);
    } else if (this.screen === 'level') {
      if (this.paused) {
        UI.updatePause(this, input);
      } else if (this.hitstop > 0) {
        this.hitstop -= dt;
        FX.update(dt, this.camera);
      } else if (this.dying) {
        this.deathTimer -= dt;
        FX.update(dt, this.camera);
        if (this.deathTimer <= 0) this.respawn(true);
      } else {
        this.updateLevel(dt);
      }
    }

    input.endStep(dt);
  };

  Game.prototype.updateLevel = function (dt) {
    var simDt = dt * (this.save.settings.assist ? 0.85 : 1);
    this.world.updatePlatforms(simDt);
    this.abilities.update(simDt, this.input);
    this.player.update(simDt, this.input);
    if (this.screen !== 'level') return;
    this.world.update(simDt, this.player);
    if (this.screen !== 'level') return;
    if (!this.dying) this.time += dt;
    this.updateCamera(dt);
    FX.update(dt, this.camera);
    document.body.dataset.assist = this.save.settings.assist ? '1' : '0';
  };

  Game.prototype.loop = function (now) {
    var raw = (now - this.last) / 1000;
    this.last = now;
    if (!isFinite(raw) || raw < 0) raw = 0;
    if (raw > 0.1) raw = 0.1;
    this.acc += raw;
    var steps = 0;
    if (!this.scripted) {
      while (this.acc >= STEP && steps < 5) {
        this.captureInterp();
        this.step(STEP);
        this.acc -= STEP;
        steps++;
      }
    } else {
      this.acc = 0;
    }
    if (steps === 5) this.acc = 0;
    // Blend factor between the last two steps; 1 draws the current step.
    var alpha = (this.scripted || steps === 5) ? 1 : clamp(this.acc / STEP, 0, 1);
    UI.updateClock(raw);
    this.render(now / 1000, alpha);
    if (!this.readyDone) {
      this.readyDone = true;
      this._resolveReady(true);
    }
    requestAnimationFrame(this._frame);
  };

  /* --------------------------------------------------------------- render */
  Game.prototype.drawMenuBackdrop = function (ctx, t) {
    var cam = { x: (t * 9) % 240, y: 30 };
    var backdrop = this.screen === 'chest' ? this.chestReturn : this.screen;
    FX.drawBackground(ctx, cam, this.bgTheme, t, { hideMoon: backdrop === 'select' });
    if (this.bgTheme === 'title') Sprites.drawTitleScene(ctx, t);
    fill(ctx, 0, 0, W, H, 'rgba(7,9,17,' + (this.bgTheme === 'title' ? 0.12 : 0.32) + ')');
  };

  Game.prototype.drawLevelScene = function (ctx, opts) {
    opts = opts || {};
    // Shake is sampled once per simulation step so its rate does not follow
    // the display refresh rate.
    var shake = { x: 0, y: 0 };
    if (!this.paused && this.screen === 'level') {
      if (this.shakeTick !== this.simTick) {
        this.shakeOffset = FX.getShakeOffset();
        this.shakeTick = this.simTick;
      }
      shake = this.shakeOffset;
    }
    var cam = {
      x: Math.round(this.camera.x + shake.x),
      y: Math.round(this.camera.y + shake.y)
    };
    var t = this.world.time;
    FX.drawBackground(ctx, cam, LEVELS[this.levelIndex].theme, t);
    this.world.draw(ctx, cam, this.save.settings.assist && (this.mode === 'campaign' || this.screen === 'level'));
    FX.drawAfterimages(ctx, cam);
    if (this.player && !this.dying) this.player.draw(ctx, cam, { gold: !!this.save.secrets.gold });
    if (this.abilities) this.abilities.drawWorld(ctx, cam, this.player);
    FX.drawParticles(ctx, cam);
    if (opts.dim) fill(ctx, 0, 0, W, H, 'rgba(5,7,14,0.45)');
  };

  Game.prototype.render = function (t, alpha) {
    var blended = alpha != null && this.applyInterp(alpha);
    try {
      this.renderFrame(t);
    } finally {
      if (blended) this.restoreInterp();
    }
  };

  Game.prototype.renderFrame = function (t) {
    var ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);

    UI.beginFrame();

    if (this.screen === 'title') {
      this.drawMenuBackdrop(ctx, UI.t);
      FX.drawWorldPost(ctx, this.save.settings.scanlines);
      FX.drawFlash(ctx);
      UI.drawTitle(this, ctx);
    } else if (this.screen === 'select') {
      this.drawMenuBackdrop(ctx, UI.t);
      FX.drawWorldPost(ctx, this.save.settings.scanlines);
      FX.drawFlash(ctx);
      UI.drawSelect(this, ctx);
    } else if (this.screen === 'chest') {
      this.drawMenuBackdrop(ctx, UI.t);
      FX.drawWorldPost(ctx, this.save.settings.scanlines);
      FX.drawFlash(ctx);
      if (this.chestReturn === 'select') UI.drawSelect(this, ctx);
      else UI.drawTitle(this, ctx);
      UI.drawChest(this, ctx);
    } else if (this.screen === 'options') {
      if (this.optionsReturn === 'pause' && this.world) {
        this.drawLevelScene(ctx, { dim: true });
      } else {
        this.drawMenuBackdrop(ctx, UI.t);
      }
      FX.drawWorldPost(ctx, this.save.settings.scanlines);
      FX.drawFlash(ctx);
      UI.drawOptions(this, ctx);
    } else if (this.screen === 'level') {
      if (this.world) {
        this.drawLevelScene(ctx);
        FX.drawWorldPost(ctx, this.save.settings.scanlines);
        FX.drawFlash(ctx);
        UI.drawHUD(this, ctx);
        this.abilities.drawCrosshair(ctx, this.input, this.paused);
        if (this.paused && !this.shotMode) UI.drawPause(this, ctx);
      }
    } else if (this.screen === 'results') {
      if (this.world) this.drawLevelScene(ctx, { dim: true });
      FX.drawWorldPost(ctx, this.save.settings.scanlines);
      FX.drawFlash(ctx);
      UI.drawResults(this, ctx);
    }
  };

  function fill(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  /* ------------------------------------------------------------------ ARK */
  Game.prototype.playRoute = function (levelId, frames) {
    var idx = -1;
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === levelId) idx = i;
    if (idx < 0) throw new Error('Unknown level ' + levelId);
    if (!Array.isArray(frames) || !frames.length) throw new Error('Route has no frames');
    this.startLevel(idx, 'campaign');
    this.scripted = true;
    this.input.clear();
    this.input.clearVirtual();
    this.acc = 0;
    var ran = 0;
    for (var f = 0; f < frames.length; f++) {
      this.input.setVirtualFrame(frames[f]);
      this.step(STEP);
      ran++;
      if (this.screen !== 'level') break;
    }
    var completed = this.screen === 'results';
    var ordered = this.world ? this.world.shards.slice().sort(function (a, b) { return a.index - b.index; }) : [];
    var flags = ordered.map(function (s) { return !!s.got; });
    var abilityUse = copy(this.abilities.used);
    var charges = copy(this.abilities.charges);
    this.input.clearVirtual();
    this.input.clear();
    this.scripted = false;
    this.acc = 0;
    this.render(performance.now() / 1000);
    return {
      screen: this.screen,
      completed: completed,
      time: this.time,
      shards: this.world ? this.world.shardCount() : 0,
      shardFlags: flags,
      deaths: this.deaths,
      level: LEVELS[this.levelIndex].id,
      frames: ran,
      abilityUse: abilityUse,
      charges: charges
    };
  };

  /* Shard verification hook. Starts clean, places the runner on a standable
     tile that is reachable in normal play, then replays real inputs. */
  Game.prototype.testShard = function (levelId, shardIndex, standTx, standTy, frames) {
    var idx = -1;
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === levelId) idx = i;
    if (idx < 0) throw new Error('Unknown level ' + levelId);
    if (!Array.isArray(frames) || !frames.length) throw new Error('Shard test has no frames');
    this.startLevel(idx, 'campaign');
    this.scripted = true;
    this.input.clear();
    this.input.clearVirtual();
    this.acc = 0;
    var p = this.player;
    p.x = standTx * 16 + 4;
    p.y = standTy * 16 - p.h - 1;
    p.vx = 0;
    p.vy = 0;
    p.onGround = true;
    p.onWall = 0;
    p.dashReady = true;
    p.dashing = false;
    p.dashTime = 0;
    p.dashCooldown = 0;
    p.jumpCut = true;
    var ran = 0;
    for (var f = 0; f < frames.length; f++) {
      this.input.setVirtualFrame(frames[f]);
      this.step(STEP);
      ran++;
      if (this.screen !== 'level') break;
    }
    var ordered = this.world ? this.world.shards.slice().sort(function (a, b) { return a.index - b.index; }) : [];
    var flags = ordered.map(function (s) { return !!s.got; });
    var got = !!(ordered[shardIndex] && ordered[shardIndex].got);
    var abilityUse = copy(this.abilities.used);
    this.input.clearVirtual();
    this.input.clear();
    this.scripted = false;
    this.acc = 0;
    this.render(performance.now() / 1000);
    return {
      level: LEVELS[this.levelIndex].id,
      index: shardIndex,
      got: got,
      shardFlags: flags,
      deaths: this.deaths,
      time: this.time,
      screen: this.screen,
      frames: ran,
      abilityUse: abilityUse
    };
  };

  /* Generic input replay for ability checks: optional stand tile, then real
     fixed-step frames (movement bits plus aim/click/ability edges). */
  Game.prototype.testInput = function (levelId, stand, frames) {
    var idx = -1;
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === levelId) idx = i;
    if (idx < 0) throw new Error('Unknown level ' + levelId);
    if (!Array.isArray(frames) || !frames.length) throw new Error('Input test has no frames');
    this.startLevel(idx, 'campaign');
    this.scripted = true;
    this.input.clear();
    this.input.clearVirtual();
    this.acc = 0;
    if (stand) {
      var p = this.player;
      p.x = stand[0] * 16 + 4;
      p.y = stand[1] * 16 - p.h - 1;
      p.vx = 0;
      p.vy = 0;
      p.onGround = true;
      p.onWall = 0;
      p.dashReady = true;
      p.dashing = false;
      p.jumpCut = true;
      this.snapCamera();
    }
    var ran = 0;
    var mantleAudit = {
      started: 0, completed: 0, frames: 0, clipped: 0, deadly: 0,
      active: false, ends: []
    };
    var wasMantling = false;
    for (var f = 0; f < frames.length; f++) {
      this.input.setVirtualFrame(frames[f]);
      this.step(STEP);
      ran++;
      var p = this.player;
      if (p && p.mantling) {
        mantleAudit.frames++;
        if (p.solidOverlaps(this.world, p.rect()).length) mantleAudit.clipped++;
        if (this.world.isDeadly(p.rect())) mantleAudit.deadly++;
      }
      if (p && p.mantling && !wasMantling) mantleAudit.started++;
      if (p && !p.mantling && wasMantling) {
        mantleAudit.completed++;
        mantleAudit.ends.push({ x: p.x, y: p.y, feet: p.y + p.h, onGround: !!p.onGround });
      }
      wasMantling = !!(p && p.mantling);
      if (this.screen !== 'level') break;
    }
    var result = {
      screen: this.screen,
      completed: this.screen === 'results',
      level: LEVELS[this.levelIndex].id,
      time: this.time,
      shards: this.world ? this.world.shardCount() : 0,
      deaths: this.deaths,
      frames: ran,
      player: this.player ? {
        x: this.player.x, y: this.player.y, vx: this.player.vx, vy: this.player.vy,
        onGround: this.player.onGround, webbing: this.player.webbing,
        mantling: this.player.mantling
      } : null,
      mantle: {
        started: mantleAudit.started,
        completed: mantleAudit.completed,
        frames: mantleAudit.frames,
        clipped: mantleAudit.clipped,
        deadly: mantleAudit.deadly,
        active: !!(this.player && this.player.mantling),
        count: this.player ? this.player.mantleCount : 0,
        finished: this.player ? this.player.mantleCompleted : 0,
        ends: mantleAudit.ends
      },
      abilities: {
        available: this.abilities.available.slice(),
        charges: copy(this.abilities.charges),
        used: copy(this.abilities.used),
        webbing: !!(this.player && this.player.webbing),
        mantling: !!(this.player && this.player.mantling)
      }
    };
    this.input.clearVirtual();
    this.input.clear();
    this.scripted = false;
    this.acc = 0;
    this.render(performance.now() / 1000);
    return result;
  };

  Game.prototype.installARK = function () {
    var self = this;
    function readState() {
      var L = self.world ? LEVELS[self.levelIndex] : null;
      return {
        screen: self.screen,
        mode: self.mode,
        level: L ? { id: L.id, name: L.name, width: self.world.width, height: self.world.height } : null,
        player: self.player ? {
          x: self.player.x,
          y: self.player.y,
          vx: self.player.vx,
          vy: self.player.vy,
          onGround: self.player.onGround,
          onWall: !!self.player.onWall,
          dashReady: self.player.dashReady,
          airJumpUsed: !!self.player.airJumpUsed,
          airJumpsThisAirtime: self.player.airJumpsThisAirtime,
          facing: self.player.facing,
          inVent: !!self.player.inVent,
          mantling: !!self.player.mantling
        } : null,
        camera: { x: self.camera.x, y: self.camera.y },
        time: self.time,
        shards: self.world ? self.world.shardCount() : 0,
        deaths: self.deaths,
        paused: self.paused,
        assist: !!self.save.settings.assist,
        secrets: copy(self.save.secrets || {}),
        skin: self.save.secrets && self.save.secrets.gold ? 'gold' : 'default',
        shardSense: !!(self.save.secrets && self.save.secrets.sense),
        abilities: {
          available: self.abilities.available.slice(),
          charges: copy(self.abilities.charges),
          used: copy(self.abilities.used),
          webbing: !!(self.player && self.player.webbing)
        }
      };
    }
    var ARK = {
      ready: this._readyPromise,
      playRoute: function (levelId, frames) { return self.playRoute(levelId, frames); },
      testShard: function (levelId, shardIndex, standTx, standTy, frames) {
        return self.testShard(levelId, shardIndex, standTx, standTy, frames);
      },
      testInput: function (levelId, stand, frames) {
        return self.testInput(levelId, stand, frames);
      },
      setAbilities: function (obj) {
        if (!obj || typeof obj !== 'object') return false;
        ['web', 'blink', 'pulse'].forEach(function (id) {
          if (id in obj) self.save.abilities[id] = !!obj[id];
        });
        self.abilities.configure();
        self.abilities.reset(false);
        self.saveNow();
        self.updateCursorMode();
        return true;
      },
      getAbilities: function () {
        var labels = {};
        for (var ai = 0; ai < self.abilities.available.length; ai++) {
          var aid = self.abilities.available[ai];
          labels[aid] = self.abilities.chargeText(aid);
        }
        return {
          saved: copy(self.save.abilities),
          available: self.abilities.available.slice(),
          charges: copy(self.abilities.charges),
          used: copy(self.abilities.used),
          labels: labels,
          infinite: !!(self.save.secrets && self.save.secrets.infinite),
          banner: self.abilities.bannerTimer,
          webbing: !!(self.player && self.player.webbing),
          mantling: !!(self.player && self.player.mantling)
        };
      },
      setMouse: function (x, y) {
        self.input.setVirtualPointer(x, y);
        return true;
      },
      setScripted: function (v) {
        self.scripted = !!v;
        self.acc = 0;
        return true;
      },
      stepVirtual: function (frame) {
        if (self.screen !== 'level') return null;
        self.scripted = true;
        self.input.setVirtualFrame(frame);
        self.step(1 / 60);
        var s = readState();
        s.ability = {
          charges: copy(self.abilities.charges),
          used: copy(self.abilities.used),
          webbing: !!(self.player && self.player.webbing),
          mantling: !!(self.player && self.player.mantling)
        };
        return s;
      },
      endVirtual: function () {
        self.input.clearVirtual();
        self.input.clear();
        self.scripted = false;
        self.acc = 0;
        self.updateCursorMode();
        return true;
      },
      loadLevel: function (id, opts) {
        opts = opts || {};
        var idx = -1;
        for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) idx = i;
        if (idx < 0) return false;
        var mode = opts.mode === 'time' || opts.mode === 'timeAttack' || opts.mode === 'time-attack' ? 'time' : 'campaign';
        self.startLevel(idx, mode);
        return true;
      },
      startCampaign: function () { self.openSelect('campaign'); },
      startTimeAttack: function () { self.openSelect('time'); },
      goTitle: function () { self.goTitle(); },
      goSelect: function (mode) { self.openSelect(mode === 'time' ? 'time' : (mode === 'campaign' ? 'campaign' : self.selectMode)); },
      goOptions: function () { self.openOptions(self.world ? 'pause' : 'title'); },
      openChest: function () { return self.openChest(); },
      closeChest: function () { return self.closeChest(); },
      getChest: function () {
        return {
          open: self.screen === 'chest',
          opening: UI.chestOpen,
          closing: !!UI.chestClosing,
          selection: UI.chestSel,
          returnTo: self.chestReturn,
          items: UI.chestItems(self)
        };
      },
      getSecrets: function () { return copy(self.save.secrets || {}); },
      setSecrets: function (obj) {
        if (!obj || typeof obj !== 'object') return false;
        if (!self.save.secrets) self.save.secrets = { gold: false, sense: false, infinite: false };
        ['gold', 'sense', 'infinite'].forEach(function (key) {
          if (key in obj) self.save.secrets[key] = obj[key] === true;
        });
        if (self.world) self.world.shardSense = !!self.save.secrets.sense;
        self.saveNow();
        return true;
      },
      teleport: function (tx, ty) {
        if (!self.player) return false;
        if (self.player.cancelMantle) self.player.cancelMantle();
        self.player.x = tx * 16 + 4;
        self.player.y = (ty + 1) * 16 - self.player.h;
        self.player.vx = 0;
        self.player.vy = 0;
        self.player.onGround = false;
        self.player.ridingPlatform = null;
        self.player.dashing = false;
        self.player.dead = false;
        self.player.dashReady = true;
        self.player.resetAirJump();
        self.snapCamera();
        return true;
      },
      setVelocity: function (vx, vy) {
        if (!self.player) return false;
        self.player.vx = vx || 0;
        self.player.vy = vy || 0;
        return true;
      },
      setPaused: function (v) {
        if (self.screen !== 'level') return false;
        self.paused = !!v;
        if (self.paused) UI.preparePause();
        return true;
      },
      setTime: function (sec) {
        self.time = Math.max(0, Number(sec) || 0);
        return true;
      },
      setShards: function (n) {
        if (!self.world) return false;
        self.world.setShards(n);
        return true;
      },
      unlockAll: function () {
        self.save.unlocked = LEVELS.length;
        self.save.abilities = { web: true, blink: true, pulse: true };
        self.abilities.configure();
        self.abilities.reset(false);
        self.saveNow();
      },
      resetSave: function () {
        self.resetProgress();
        self.save.unlocked = 1;
        self.saveNow();
      },
      seedDemoSave: function () {
        var s = defaultSave();
        s.unlocked = LEVELS.length;
        s.deaths = 64;
        s.runs = 51;
        var demo = [
          { t: 38.24, m: 'gold', sh: [true, true, true] },
          { t: 71.80, m: 'gold', sh: [true, true, false] },
          { t: 66.42, m: 'silver', sh: [true, false, true] },
          { t: 118.20, m: 'bronze', sh: [true, true, true] },
          { t: 94.10, m: 'silver', sh: [true, false, true] },
          { t: 156.30, m: 'bronze', sh: [true, true, false] },
          { t: 121.05, m: 'silver', sh: [true, true, false] },
          { t: 233.00, m: 'bronze', sh: [false, true, true] },
          { t: 142.60, m: 'gold', sh: [true, true, true] },
          { t: 118.35, m: 'silver', sh: [true, true, true] },
          { t: 128.70, m: 'gold', sh: [true, false, true] },
          { t: 184.15, m: 'silver', sh: [true, true, true] }
        ];
        var medalCycle = ['gold', 'silver', 'bronze'];
        for (var i = 0; i < LEVELS.length; i++) {
          // Vaults past the authored demo rows get deterministic filler.
          var d = demo[i] || {
            t: 95 + ((i * 37) % 120) + 0.45,
            m: medalCycle[i % 3],
            sh: [true, i % 2 === 0, i % 3 !== 0]
          };
          s.completed[LEVELS[i].id] = true;
          s.bestTimes[LEVELS[i].id] = d.t;
          s.medals[LEVELS[i].id] = d.m;
          s.shards[LEVELS[i].id] = d.sh.slice();
        }
        s.settings = { music: true, sfx: true, shake: true, scanlines: true, assist: false, muted: false };
        s.abilities = { web: true, blink: true, pulse: true };
        self.save = s;
        self.settings = s.settings;
        self.saveNow();
        self.applySettings();
        self.setMutedUI();
        self.abilities.configure();
        self.abilities.reset(false);
      },
      winLevel: function () { return self.winLevel(); },
      killPlayer: function () { self.killPlayer(); },
      setAssist: function (v) {
        self.save.settings.assist = !!v;
        self.applySettings();
        self.saveNow();
        document.body.dataset.assist = v ? '1' : '0';
      },
      getState: function () { return readState(); },
      getLevels: function () { return self.getLevels(); },
      getLevelInfo: function () {
        if (!self.world) return null;
        var w = self.world;
        var info = {
          id: LEVELS[self.levelIndex].id,
          name: LEVELS[self.levelIndex].name,
          width: w.width,
          height: w.height,
          spawnTile: { x: w.spawnTile.x, y: w.spawnTile.y },
          exitTile: { x: w.exitTile.x, y: w.exitTile.y },
          shardsTotal: w.shards.length,
          keysTotal: w.keysTotal,
          keysRequired: w.keysRequired,
          spawnInsideSolid: w.spawnCollides(),
          playerInsideSolid: false,
          checkpoint: w.checkpoint ? { tx: w.checkpoint.tx, ty: w.checkpoint.ty, x: w.checkpoint.x, y: w.checkpoint.y } : null,
          checkpointReached: !!w.checkpointReached,
          platforms: w.platforms.map(function (p) {
            return { x: p.x, y: p.y, w: p.w, h: p.h, axis: p.axis, range: p.range, speed: p.speed };
          }),
          gates: { a: w.gateOpen.a, b: w.gateOpen.b },
          timedGate: { open: w.timedGateOpen, timer: w.timedTimer, progress: w.timedGateProgress, pendingClose: w.timedGatePendingClose, presses: w.timedPresses },
          energyGates: w.energyGates.map(function (g) { return { tx: g.tx, ty: g.ty }; }),
          timedPlates: w.timedPlates.map(function (p) { return { tx: p.tx, ty: p.ty, occupied: p.occupied, presses: p.presses }; }),
          crackedWalls: w.crackedWalls.map(function (c) { return { tx: c.tx, ty: c.ty, broken: c.broken }; }),
          vents: w.vents.map(function (v) { return { tx: v.tx, ty: v.ty }; }),
          pads: w.pads.map(function (p) { return { tx: p.tx, ty: p.ty, bounces: p.bounces, cooldown: p.cooldown, squash: p.squash }; }),
          plates: w.plates.map(function (p) { return { color: p.color, occupied: p.occupied }; }),
          keys: w.keys,
          doorsOpened: w.doorsOpened,
          ability: {
            available: self.abilities.available.slice(),
            charges: copy(self.abilities.charges),
            used: copy(self.abilities.used),
            webbing: !!(self.player && self.player.webbing)
          }
        };
        if (self.player) {
          var p = self.player;
          var x0 = Math.floor(p.x / 16), x1 = Math.floor((p.x + p.w - 0.1) / 16);
          var y0 = Math.floor(p.y / 16), y1 = Math.floor((p.y + p.h - 0.1) / 16);
          for (var ty = y0; ty <= y1; ty++) {
            for (var tx = x0; tx <= x1; tx++) if (w.solidAt(tx, ty)) info.playerInsideSolid = true;
          }
        }
        return info;
      },
      getSave: function () { return copy(self.save); },
      selectLevel: function (i) {
        self.openSelect(self.selectMode);
        if (i >= 0 && i < LEVELS.length) {
          UI.selectSel = i;
          self.previewLevel(i);
        }
      }
    };
    window.ARK = ARK;
  };

  window.addEventListener('load', function () {
    window.Shardwalk = new Game();
  });
})();
