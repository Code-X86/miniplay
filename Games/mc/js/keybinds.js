'use strict';
// ================= KEY BINDINGS =================
// The game reads fixed key codes. A capture-phase listener translates the player's chosen key into the code the game
// expects, so every existing control follows the binding without being rewritten.
const KEYBINDS = (() => {
  const STORE = 'bc_keys';
  const ACTIONS = [
    ['KeyW', 'Move forward'], ['KeyS', 'Move back'], ['KeyA', 'Strafe left'], ['KeyD', 'Strafe right'], ['Space', 'Jump / swim'],
    ['ShiftLeft', 'Sneak'], ['KeyR', 'Sprint'], ['KeyC', 'Fly down'], ['KeyF', 'Toggle flight'], ['KeyE', 'Inventory'],
    ['KeyQ', 'Drop item'], ['KeyT', 'Chat'], ['KeyZ', 'Zoom'], ['KeyM', 'Minimap'], ['KeyB', 'Add waypoint'],
  ];
  const RESERVED = new Set(['Escape', 'Enter', 'Slash', 'F1', 'F2', 'F3', 'F5', 'F6', 'F7', 'F11', 'F12']);
  let bound = {};                // action code -> chosen physical code
  try { bound = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) {}
  let toGame = new Map(), waiting = null;

  function rebuild() {
    toGame = new Map();
    // a default key whose action moved elsewhere does nothing, unless another action takes it
    for (const [action] of ACTIONS) if (bound[action] && bound[action] !== action) toGame.set(action, 'Unbound');
    for (const [action] of ACTIONS) toGame.set(bound[action] || action, action);
  }
  const keyOf = action => bound[action] || action;
  const label = code => code.replace(/^Key|^Digit/, '').replace(/^Arrow(.*)/, '$1 arrow').replace(/(Shift|Control|Alt)(Left|Right)/, '$2 $1');

  function set(action, code) {
    // whoever held this key takes the old one, so two actions never share a key
    const other = ACTIONS.find(([a]) => a !== action && keyOf(a) === code);
    if (other) bound[other[0]] = keyOf(action);
    bound[action] = code;
    for (const k in bound) if (bound[k] === k) delete bound[k];
    save();
  }
  function reset() { bound = {}; save(); }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(bound)); } catch (e) {} rebuild(); }

  function translate(e) {
    if (waiting) {
      if (e.type !== 'keydown') return;
      e.preventDefault(); e.stopImmediatePropagation();
      const done = waiting; waiting = null;
      if (!RESERVED.has(e.code) && !/^Digit/.test(e.code)) set(done.action, e.code);
      done.refresh();
      return;
    }
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const mapped = toGame.get(e.code);
    if (mapped && mapped !== e.code) Object.defineProperty(e, 'code', { configurable: true, get: () => mapped });
  }
  addEventListener('keydown', translate, true);
  addEventListener('keyup', translate, true);

  // adds the rebinding rows to the Options screen
  function rows(row) {
    const buttons = [];
    const refresh = () => { for (const b of buttons) b.el.textContent = label(keyOf(b.action)); };
    for (const [action, name] of ACTIONS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tbtn';
      b.onclick = e => { e.preventDefault(); refresh(); waiting = { action, refresh }; b.textContent = 'Press a key…'; b.blur(); };
      buttons.push({ action, el: b });
      row(name, b);
    }
    const r = document.createElement('button'); r.type = 'button'; r.className = 'tbtn'; r.textContent = 'Reset';
    r.onclick = e => { e.preventDefault(); waiting = null; reset(); refresh(); };
    row('Default keys', r);
    refresh();
  }

  rebuild();
  return { rows, set, reset, keyOf };
})();
