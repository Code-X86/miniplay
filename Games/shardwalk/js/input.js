/* SHARDWALK - keyboard input with per-step edges and press-age buffers. */
(function () {
  'use strict';

  var MAP = {
    ArrowLeft: ['left'],
    KeyA: ['left'],
    ArrowRight: ['right'],
    KeyD: ['right'],
    ArrowUp: ['up', 'menuUp', 'jump'],
    KeyW: ['up', 'menuUp', 'jump'],
    ArrowDown: ['down', 'menuDown'],
    KeyS: ['down', 'menuDown'],
    Space: ['jump', 'confirm'],
    KeyZ: ['jump'],
    ShiftLeft: ['dash'],
    ShiftRight: ['dash'],
    KeyX: ['dash'],
    Enter: ['confirm'],
    NumpadEnter: ['confirm'],
    Escape: ['pause', 'back'],
    KeyP: ['pause'],
    KeyR: ['restart'],
    KeyM: ['mute'],
    KeyF: ['fullscreen'],
    KeyE: ['web'],
    KeyQ: ['blink'],
    KeyV: ['pulse']
  };

  var PREVENT = {
    Space: true, ArrowUp: true, ArrowDown: true, ArrowLeft: true, ArrowRight: true,
    Tab: true, KeyZ: true, KeyX: true
  };

  function Input(canvas) {
    this.canvas = canvas;
    this.down = Object.create(null);
    this.pressed = Object.create(null);
    this.released = Object.create(null);
    this.pressAge = Object.create(null);
    this.anyPressed = false;
    this.onBlur = null;
    this.onFirstGesture = null;
    this.onKey = null;
    this.onChar = null;
    this.onPointerDown = null;
    this.onPointerMove = null;
    this.onPointerLeave = null;
    this._gestured = false;
    this.virtualBits = 0;
    this.virtualMouse = 0;
    this.virtualAbility = 0;
    this.mouseX = 240;
    this.mouseY = 135;
    this.mouseIn = false;
    this.mouseDown = [false, false, false];
    this.mousePressed = [false, false, false];
    this.mouseReleased = [false, false, false];
    this._virtualMaskActions = [
      { bit: 1, action: 'left' },
      { bit: 2, action: 'right' },
      { bit: 4, action: 'jump' },
      { bit: 8, action: 'dash' },
      { bit: 16, action: 'down' }
    ];
    this._virtualAbilityActions = [
      { bit: 1, action: 'web' },
      { bit: 2, action: 'blink' },
      { bit: 4, action: 'pulse' }
    ];
    this._bind();
    var actions = ['left', 'right', 'up', 'down', 'jump', 'dash', 'pause', 'back',
      'restart', 'mute', 'fullscreen', 'confirm', 'menuUp', 'menuDown',
      'web', 'blink', 'pulse'];
    for (var i = 0; i < actions.length; i++) this.pressAge[actions[i]] = 999;
  }

  Input.prototype._bind = function () {
    var self = this;

    window.addEventListener('keydown', function (e) {
      // Keep the browser from scrolling the page while the game has focus.
      if (PREVENT[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
      var acts = MAP[e.code];
      if (!acts && !self.onChar) return;
      if (!self._gestured) {
        self._gestured = true;
        if (self.onFirstGesture) self.onFirstGesture();
      }
      if (e.repeat) return;
      // A menu-only rolling word can claim a key before its normal mapping.
      // Returning true swallows that press so the final "s" in the sequence
      // does not also scroll the title or level-select menu.
      if (self.onChar && !e.ctrlKey && !e.metaKey && !e.altKey &&
          self.onChar(e.code, e) === true) return;
      if (!acts) return;
      for (var i = 0; i < acts.length; i++) {
        var a = acts[i];
        if (!self.down[a]) {
          self.down[a] = true;
          self.pressed[a] = true;
          self.pressAge[a] = 0;
          self.anyPressed = true;
        }
      }
      if (self.onKey) self.onKey(e.code, e);
    }, { passive: false });

    window.addEventListener('keyup', function (e) {
      var acts = MAP[e.code];
      if (!acts) return;
      for (var i = 0; i < acts.length; i++) {
        var a = acts[i];
        if (self.down[a]) {
          self.down[a] = false;
          self.released[a] = true;
        }
      }
    });

    window.addEventListener('blur', function () {
      if (self.onBlur) self.onBlur();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && self.onBlur) self.onBlur();
    });

    window.addEventListener('pointerdown', function () {
      if (!self._gestured) {
        self._gestured = true;
        if (self.onFirstGesture) self.onFirstGesture();
      } else if (self.onFirstGesture) {
        self.onFirstGesture();
      }
    }, { passive: true });

    // Mouse aiming is measured in the 480 x 270 game space. The canvas is
    // stretched to the 16:9 stage, so CSS pixels are converted through its
    // bounding box; no separate letterbox maths is needed.
    function toGame(e) {
      var c = self.canvas;
      var r = c.getBoundingClientRect();
      if (!r.width || !r.height) return { x: self.mouseX, y: self.mouseY };
      var x = (e.clientX - r.left) / r.width * 480;
      var y = (e.clientY - r.top) / r.height * 270;
      return {
        x: Math.max(0, Math.min(479.99, x)),
        y: Math.max(0, Math.min(269.99, y))
      };
    }

    self.canvas.addEventListener('pointermove', function (e) {
      var p = toGame(e);
      self.mouseX = p.x;
      self.mouseY = p.y;
      self.mouseIn = true;
      if (self.onPointerMove) self.onPointerMove(p.x, p.y);
    });

    self.canvas.addEventListener('pointerdown', function (e) {
      var p = toGame(e);
      self.mouseX = p.x;
      self.mouseY = p.y;
      self.mouseIn = true;
      var button = e.button == null ? 0 : e.button;
      if (button === 2 || button === 1) e.preventDefault();
      if (button >= 0 && button < 3) {
        if (!self.mouseDown[button]) {
          self.mouseDown[button] = true;
          self.mousePressed[button] = true;
        }
      }
      if (!self._gestured) {
        self._gestured = true;
        if (self.onFirstGesture) self.onFirstGesture();
      } else if (self.onFirstGesture) {
        self.onFirstGesture();
      }
      if (self.onPointerDown) self.onPointerDown(p.x, p.y, button);
    }, { passive: false });

    window.addEventListener('pointerup', function (e) {
      var button = e.button == null ? 0 : e.button;
      if (button >= 0 && button < 3) {
        if (self.mouseDown[button]) {
          self.mouseDown[button] = false;
          self.mouseReleased[button] = true;
        }
      }
    });

    self.canvas.addEventListener('pointerleave', function () {
      self.mouseIn = false;
      if (self.onPointerLeave) self.onPointerLeave();
    });

    self.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };

  Input.prototype.mouseWasPressed = function (button) {
    return !!this.mousePressed[button];
  };

  Input.prototype.mouseIsDown = function (button) {
    return !!this.mouseDown[button];
  };

  Input.prototype.setVirtualPointer = function (x, y) {
    this.mouseX = Math.max(0, Math.min(479.99, Number(x) || 0));
    this.mouseY = Math.max(0, Math.min(269.99, Number(y) || 0));
    this.mouseIn = true;
  };

  Input.prototype.setVirtualMouse = function (mask) {
    mask = mask | 0;
    // Route mask: 1 = left, 2 = right, 4 = middle.
    var pairs = [[1, 0], [2, 2], [4, 1]];
    for (var i = 0; i < pairs.length; i++) {
      var bit = pairs[i][0], button = pairs[i][1];
      var now = !!(mask & bit);
      var was = !!(this.virtualMouse & bit);
      if (now && !was) {
        this.mouseDown[button] = true;
        this.mousePressed[button] = true;
      } else if (!now && was) {
        this.mouseDown[button] = false;
        this.mouseReleased[button] = true;
      }
    }
    this.virtualMouse = mask;
  };

  Input.prototype.setVirtualAbility = function (mask) {
    mask = mask | 0;
    if (mask === this.virtualAbility) return;
    for (var i = 0; i < this._virtualAbilityActions.length; i++) {
      var item = this._virtualAbilityActions[i];
      var now = !!(mask & item.bit);
      var was = !!(this.virtualAbility & item.bit);
      if (now && !was) {
        this.down[item.action] = true;
        this.pressed[item.action] = true;
        this.pressAge[item.action] = 0;
        this.anyPressed = true;
      } else if (!now && was) {
        this.down[item.action] = false;
        this.released[item.action] = true;
      }
    }
    this.virtualAbility = mask;
  };

  /* A route frame is either the legacy movement bitmask, or an object:
     { b, x, y, m, k } where b is movement, x/y the aim point, m mouse
     buttons (1 left, 2 right, 4 middle) and k ability keys (1 E, 2 Q, 4 V). */
  Input.prototype.setVirtualFrame = function (frame) {
    if (frame == null) { this.setVirtualBits(0); this.setVirtualMouse(0); this.setVirtualAbility(0); return; }
    if (typeof frame === 'number') {
      this.setVirtualBits(frame | 0);
      this.setVirtualMouse(0);
      this.setVirtualAbility(0);
      return;
    }
    this.setVirtualBits(frame.b | 0);
    if (typeof frame.x === 'number' && typeof frame.y === 'number') this.setVirtualPointer(frame.x, frame.y);
    this.setVirtualMouse(frame.m | 0);
    this.setVirtualAbility(frame.k | 0);
  };

  Input.prototype.isDown = function (action) {
    return !!this.down[action];
  };

  Input.prototype.wasPressed = function (action) {
    return !!this.pressed[action];
  };

  Input.prototype.wasReleased = function (action) {
    return !!this.released[action];
  };

  // True if the action was pressed within `window` seconds.
  Input.prototype.buffered = function (action, windowSec) {
    return this.pressAge[action] <= windowSec;
  };

  Input.prototype.consume = function (action) {
    this.pressAge[action] = 999;
  };

  // Called once per fixed simulation step, after the simulation has consumed edges.
  Input.prototype.endStep = function (dt) {
    this.anyPressed = false;
    for (var k in this.pressed) this.pressed[k] = false;
    for (var r in this.released) this.released[r] = false;
    for (var b = 0; b < 3; b++) {
      this.mousePressed[b] = false;
      this.mouseReleased[b] = false;
    }
    for (var a in this.pressAge) {
      if (this.pressAge[a] < 900) this.pressAge[a] += dt;
    }
  };

  Input.prototype.clear = function () {
    for (var k in this.down) this.down[k] = false;
    for (var p in this.pressed) this.pressed[p] = false;
    for (var r in this.released) this.released[r] = false;
    for (var a in this.pressAge) this.pressAge[a] = 999;
    for (var b = 0; b < 3; b++) {
      this.mouseDown[b] = false;
      this.mousePressed[b] = false;
      this.mouseReleased[b] = false;
    }
    this.anyPressed = false;
  };

  /* Test/playtest hook: replace the five movement actions with a bitmask.
     Rising edges create the same press buffers a real key would. */
  Input.prototype.setVirtualBits = function (bits) {
    bits = bits | 0;
    if (bits === this.virtualBits) return;
    for (var i = 0; i < this._virtualMaskActions.length; i++) {
      var item = this._virtualMaskActions[i];
      var now = !!(bits & item.bit);
      var was = !!(this.virtualBits & item.bit);
      if (now && !was) {
        this.down[item.action] = true;
        this.pressed[item.action] = true;
        this.pressAge[item.action] = 0;
        this.anyPressed = true;
      } else if (!now && was) {
        this.down[item.action] = false;
        this.released[item.action] = true;
      }
    }
    this.virtualBits = bits;
  };

  Input.prototype.clearVirtual = function () {
    if (this.virtualBits) {
      for (var i = 0; i < this._virtualMaskActions.length; i++) {
        var item = this._virtualMaskActions[i];
        if (this.virtualBits & item.bit) {
          this.down[item.action] = false;
          this.released[item.action] = true;
        }
      }
    }
    if (this.virtualAbility) {
      for (var j = 0; j < this._virtualAbilityActions.length; j++) {
        var ab = this._virtualAbilityActions[j];
        if (this.virtualAbility & ab.bit) {
          this.down[ab.action] = false;
          this.released[ab.action] = true;
        }
      }
    }
    var pairs = [[1, 0], [2, 2], [4, 1]];
    for (var b = 0; b < pairs.length; b++) {
      if (this.virtualMouse & pairs[b][0]) {
        this.mouseDown[pairs[b][1]] = false;
        this.mouseReleased[pairs[b][1]] = true;
      }
    }
    this.virtualBits = 0;
    this.virtualAbility = 0;
    this.virtualMouse = 0;
  };

  Input.prototype.clearMouse = function () {
    for (var b = 0; b < 3; b++) {
      this.mouseDown[b] = false;
      this.mousePressed[b] = false;
      this.mouseReleased[b] = false;
    }
    this.virtualMouse = 0;
  };

  window.Input = Input;
})();
