'use strict';
// ================= DEBUG TOOLKIT: core =================
// Registry, hooks, the debug menu (` key), key bindings and macros. Everything here is for a player named "debug".
const DBG = (() => {
  const KEY = 'blockcraft-debug';
  const cmds = new Map(), usage = {}, args = {};
  const hooks = { sim: [], frame: [], cam: [], draw: [], reset: [], player: [] };
  let store = { binds: {}, macros: {}, favorites: [], kits: {}, layouts: {}, ui: null, bench: null };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') Object.assign(store, s); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const say = m => chat('§a' + m), note = m => chat('§7' + m), warn = m => chat('§c' + m);
  const on = () => DEBUG.isDebug();
  const flag = (a, current) => a[0] === 'on' ? true : a[0] === 'off' ? false : !current;
  const num = (v, fallback, lo, hi) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback; };

  // def: { group, desc, usage, run(args), isOn?() , ask? (needs typed arguments), words?() }
  function add(name, def) {
    def.name = name;
    cmds.set(name, def);
    usage[name] = def.usage || '';
    if (def.words) args[name] = def.words;
    COMMANDS[name] = a => { if (!on()) return warn('Unknown command. Type /help for help.'); def.run(a); };
    DEBUG.names.push(name);
  }
  // an on/off command with the usual wording
  function toggle(name, group, desc, get, set) {
    add(name, { group, desc, usage: '[on|off]', isOn: get, words: () => ['on', 'off'], run: a => { const v = flag(a, get()); set(v); say(desc.split(':')[0] + (v ? ' on' : ' off')); } });
  }

  // ---------- projection onto the screen ----------
  function project(x, y, z) {
    const v = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
    const ax = v[0] * x + v[4] * y + v[8] * z + v[12], ay = v[1] * x + v[5] * y + v[9] * z + v[13], az = v[2] * x + v[6] * y + v[10] * z + v[14];
    if (az > -0.12) return null;
    return [innerWidth / 2 + ax / -az * p[0] * innerWidth / 2, innerHeight / 2 - ay / -az * p[5] * innerHeight / 2];
  }

  // ---------- page elements ----------
  const style = document.createElement('style');
  style.textContent = `
  #dbgdraw{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:1}
  .dbgbox{position:fixed;z-index:4;background:rgba(0,0,0,.68);color:#dfffe9;font:13px 'Courier New',monospace;padding:6px 10px;white-space:pre;pointer-events:none;border:1px solid rgba(125,255,207,.3)}
  #dbgmenu{position:fixed;z-index:30;right:12px;top:12px;bottom:12px;width:min(460px,calc(100vw - 24px));display:none;flex-direction:column;background:rgba(14,18,22,.96);border:2px solid #3ddc97;color:#eee;font:13px system-ui,sans-serif}
  #dbgmenu header{display:flex;gap:6px;padding:8px;border-bottom:1px solid #333}
  #dbgmenu input{background:#05070a;border:1px solid #3a4650;color:#fff;padding:5px 7px;font:inherit;min-width:0}
  #dbgmenu button{background:#24303a;border:1px solid #455562;color:#fff;padding:5px 10px;cursor:pointer;font:inherit}
  #dbgmenu button:hover{border-color:#3ddc97}
  #dbgmenu button.on{background:#1f8f5f;border-color:#3ddc97}
  #dbglist{overflow-y:auto;padding:4px 8px 12px}
  #dbglist h3{margin:10px 0 4px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#7dffcf}
  .dbgrow{display:grid;grid-template-columns:24px 1fr auto;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06)}
  .dbgrow small{display:block;color:#9aa8b2}
  .dbgrow .star{padding:2px 4px;background:none;border:0;color:#666}
  .dbgrow .star.fav{color:#ffd23f}
  .dbgrow .act{display:flex;gap:4px}
  .dbgrow .act input{width:130px}`;
  document.head.appendChild(style);
  const sheet = document.createElement('canvas'); sheet.id = 'dbgdraw'; document.body.appendChild(sheet);
  const pen = sheet.getContext('2d');
  function box(css) { const e = document.createElement('div'); e.className = 'dbgbox'; e.style.cssText = css + ';display:none'; document.body.appendChild(e); return e; }

  // ---------- overlays that need the mouse (menu, screen editor) ----------
  let overlay = null;   // { close() }
  const baseLock = lockPointer, baseMenu = showMenu, baseHint = showResumeHint;
  lockPointer = function () { if (!overlay) baseLock(); };
  showMenu = function (id) { if (!(overlay && id === 'pause')) baseMenu(id); };
  showResumeHint = function () { if (!overlay) baseHint(); };
  function openOverlay(o) {
    closeOverlay(true);
    // the chat box locks the pointer again as it closes, so open after it has finished
    setTimeout(() => { overlay = o; o.open(); document.exitPointerLock(); }, 0);
  }
  function closeOverlay(keepUnlocked) {
    if (!overlay) return;
    const o = overlay; overlay = null; o.close();
    if (!keepUnlocked && playing) lockPointer();
  }

  // ---------- world speed (freeze / slow motion / fast forward) ----------
  const world_ = { speed: 1, step: 0 };
  function scaled(fn) {
    return function (dt) {
      const speed = world_.step > 0 ? 1 : world_.speed;
      if (speed === 1) return fn.apply(this, arguments);
      if (speed <= 0) return;
      const n = Math.ceil(speed);
      for (let i = 0; i < n; i++) fn.call(this, dt * speed / n);
    };
  }
  const halted = () => world_.speed === 0 && world_.step <= 0;
  world_.halted = halted;
  // everything else that moves by itself: weather, birds, bats and butterflies, crops, chest lids, portals
  const held = fn => function () { if (!halted()) return fn.apply(this, arguments); };
  updateWeather = held(updateWeather); dimTick = held(dimTick); tickChestAnim = held(tickChestAnim);
  AMBIENT.update = held(AMBIENT.update); FARM.tick = held(FARM.tick);
  let lag = 0, seen = performance.now(), wasHalted = false;
  animNow = () => { const now = performance.now(); if (wasHalted) lag += now - seen; wasHalted = halted(); seen = now; return now - lag; };

  // sound: pause the audio engine, and drop new sounds so they don't all play at once afterwards
  let muted = false;
  function syncSound() {
    if (!AC) return;
    if (muted === halted() && !(muted && AC.state === 'running')) return;   // anything that restarted audio while frozen
    muted = halted();
    (muted ? AC.suspend() : AC.resume()).catch(() => {});
  }
  for (const type of [AudioBufferSourceNode, OscillatorNode]) {
    const start = type.prototype.start;
    type.prototype.start = function (...args) { if (muted && !this.loop) this.disconnect(); return start.apply(this, args); };
  }
  const baseInit = initAudio;
  initAudio = function () { baseInit.apply(this, arguments); if (muted && AC) AC.suspend().catch(() => {}); };   // clicking back in must not unmute

  updateMobs = scaled(updateMobs); spawnTick = scaled(spawnTick); updateDropped = scaled(updateDropped); tickFurnaces = scaled(tickFurnaces); waterTick = scaled(waterTick);

  // ---------- hooks into the frame ----------
  const call = (list, a, b) => { for (const f of list) { try { f(a, b); } catch (e) { if (!f.failed) { f.failed = true; console.error(e); } } } };
  const baseParticles = updateParticles;
  updateParticles = function (dt) {
    baseParticles(halted() ? 0 : dt);
    if (world_.speed !== 1 && gameRule('doDaylightCycle')) time = ((time + dt * ((world_.step > 0 ? 1 : world_.speed) - 1) / 1200) % 1 + 1) % 1;
    if (world_.step > 0) world_.step -= dt;
    call(hooks.sim, dt);
  };
  const baseCam = UIX.camHook;
  UIX.camHook = function (dt) { baseCam.apply(this, arguments); call(hooks.cam, dt); };
  const basePost = UIX.postFrame;
  let drew = false, checked = 0, wasOn = false;
  UIX.postFrame = function () {
    basePost.apply(this, arguments);
    syncSound();
    const now = performance.now();
    if (now - checked > 500) { checked = now; const is = on(); if (wasOn && !is) resetAll(); wasOn = is; }
    const visible = playing && !document.body.classList.contains('nohud');
    if (drew) { pen.clearRect(0, 0, sheet.width, sheet.height); drew = false; }
    if (visible && on() && hooks.draw.some(f => f.active && f.active())) {
      if (sheet.width !== innerWidth || sheet.height !== innerHeight) { sheet.width = innerWidth; sheet.height = innerHeight; }
      camera.updateMatrixWorld();
      drew = true;
      call(hooks.draw.filter(f => f.active()), pen, project);
    }
    call(hooks.frame, now, visible);
  };
  const basePlayer = updatePlayer;
  updatePlayer = function (dt, controls) {
    // a hook that returns true has taken over the player this frame (free camera, riding, possessing)
    for (const f of hooks.player) if (f.before && f.before(dt, controls)) return;
    const wasGround = player.onGround;
    basePlayer(dt, controls);
    for (const f of hooks.player) if (f.after) f.after(dt, wasGround);
  };

  function resetAll() {
    closeOverlay(true);
    world_.speed = 1; world_.step = 0;
    syncSound();
    call(hooks.reset);
  }
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { resetAll(); baseClear(); };
  const baseStop = stopGame;
  stopGame = function () { resetAll(); pen.clearRect(0, 0, sheet.width, sheet.height); baseStop(); };

  // ---------- debug menu ----------
  const menu = document.createElement('div'); menu.id = 'dbgmenu';
  menu.innerHTML = '<header><input id="dbgsearch" placeholder="Search" style="flex:1"><button id="dbgoff">All off</button><button id="dbgclose">Close</button></header><div id="dbglist"></div>';
  document.body.appendChild(menu);
  const list = menu.querySelector('#dbglist'), search = menu.querySelector('#dbgsearch');
  menu.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' || e.code === 'Backquote') { e.preventDefault(); closeOverlay(); } });
  for (const type of ['mousedown', 'mouseup', 'wheel']) menu.addEventListener(type, e => e.stopPropagation());
  menu.querySelector('#dbgclose').onclick = () => closeOverlay();
  menu.querySelector('#dbgoff').onclick = () => { resetAll(); say('All debug features off'); };
  search.oninput = () => fill();

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  function row(def) {
    const r = el('div', 'dbgrow');
    const fav = store.favorites.includes(def.name);
    const star = el('button', 'star' + (fav ? ' fav' : ''), '★');
    star.onclick = () => { store.favorites = fav ? store.favorites.filter(n => n !== def.name) : [...store.favorites, def.name]; save(); fill(); };
    const label = el('div'); label.append(el('b', '', '/' + def.name), el('small', '', def.desc + (def.ask ? '  ' + def.usage : '')));
    const act = el('div', 'act');
    const run = a => { submitChat('/' + def.name + (a ? ' ' + a : '')); setTimeout(fill, 30); };
    if (def.ask) {
      const input = el('input'); input.placeholder = def.example || '';
      input.onkeydown = e => { if (e.key === 'Enter') run(input.value.trim() || def.example); };
      const go = el('button', '', 'Run'); go.onclick = () => run(input.value.trim() || def.example);
      act.append(input, go);
    } else {
      const isOn = def.isOn && def.isOn();
      const go = el('button', isOn ? 'on' : '', def.isOn ? (isOn ? 'On' : 'Off') : 'Run');
      go.onclick = () => run('');
      act.append(go);
    }
    r.append(star, label, act);
    return r;
  }
  function fill() {
    const term = search.value.trim().toLowerCase(), scroll = list.scrollTop;
    const all = [...cmds.values()].filter(d => !term || (d.name + ' ' + d.desc + ' ' + d.group).toLowerCase().includes(term));
    list.textContent = '';
    const groups = new Map();
    const favs = all.filter(d => store.favorites.includes(d.name));
    if (favs.length) groups.set('Favorites', favs);
    for (const d of all) { if (!groups.has(d.group)) groups.set(d.group, []); groups.get(d.group).push(d); }
    for (const [name, defs] of groups) { list.append(el('h3', '', name)); for (const d of defs) list.append(row(d)); }
    list.scrollTop = scroll;
  }
  const menuOverlay = { open() { fill(); menu.style.display = 'flex'; }, close() { menu.style.display = 'none'; } };

  // ---------- keys: menu and bindings ----------
  const TAKEN = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyT', 'KeyF', 'KeyR', 'Space', 'Enter', 'Escape', 'Slash', 'ShiftLeft', 'ControlLeft', 'Backquote', 'F1', 'F3', 'F5']);
  const keyCode = k => /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^[0-9]$/.test(k) ? 'Numpad' + k : /^f([1-9]|1[0-2])$/i.test(k) ? k.toUpperCase() : null;
  addEventListener('keydown', e => {
    if (overlay && e.key === 'Escape') { e.preventDefault(); closeOverlay(); return; }
    if (!playing || chatOpen || screen || e.repeat || !on()) return;
    if (e.code === 'Backquote') { e.preventDefault(); if (overlay) closeOverlay(); else if (locked) openOverlay(menuOverlay); return; }
    if (locked && Object.prototype.hasOwnProperty.call(store.binds, e.code)) { e.preventDefault(); submitChat('/' + store.binds[e.code]); }
  });

  add('debug', { group: 'Menu', desc: 'Open the debug menu (or press `), or switch everything off', usage: '[menu|reset]', words: () => ['menu', 'reset'],
    run: a => { if (a[0] === 'reset') { resetAll(); return say('All debug features off'); } openOverlay(menuOverlay); } });
  add('bind', { group: 'Menu', desc: 'Run a command with one key', usage: '<key> <command> | list', ask: true, example: 'g god', run: a => {
    if (!a.length || a[0] === 'list') { const rows = Object.entries(store.binds); return rows.length ? rows.forEach(([k, c]) => note(k.replace('Key', '') + ' → /' + c)) : note('Nothing bound. /bind g god'); }
    const code = keyCode(a[0]);
    if (!code || TAKEN.has(code)) return warn('Pick a letter, number-pad digit or F-key the game does not already use');
    const command = a.slice(1).join(' ').replace(/^\//, '');
    if (!command) return warn('Usage: /bind <key> <command>');
    store.binds[code] = command; save(); say(a[0].toUpperCase() + ' now runs /' + command);
  } });
  add('unbind', { group: 'Menu', desc: 'Remove a key binding', usage: '<key|all>', ask: true, example: 'all', run: a => {
    if (a[0] === 'all') store.binds = {}; else delete store.binds[keyCode(a[0] || '') || ''];
    save(); say('Updated bindings');
  } });
  let depth = 0;
  add('macro', { group: 'Menu', desc: 'Run several commands in a row', usage: 'save <name> <cmd> ; <cmd> | <name> | list | delete <name>', ask: true, example: 'list', run: a => {
    const has = n => Object.prototype.hasOwnProperty.call(store.macros, n);
    if (!a.length || a[0] === 'list') { const rows = Object.entries(store.macros); return rows.length ? rows.forEach(([n, c]) => note(n + ': ' + c.join(' ; '))) : note('No macros. /macro save camp time noon ; god on'); }
    if (a[0] === 'save') {
      const steps = a.slice(2).join(' ').split(';').map(s => s.trim().replace(/^\//, '')).filter(Boolean);
      if (!a[1] || !steps.length || ['save', 'list', 'delete', '__proto__'].includes(a[1])) return warn('Usage: /macro save <name> <cmd> ; <cmd>');
      store.macros[a[1]] = steps; save(); return say('Saved macro ' + a[1]);
    }
    if (a[0] === 'delete') { if (has(a[1])) delete store.macros[a[1]]; save(); return say('Deleted'); }
    if (!has(a[0])) return warn('No macro called ' + a[0]);
    if (depth > 3) return warn('Macros are calling each other in a loop');
    depth++; try { for (const c of store.macros[a[0]]) submitChat('/' + c); } finally { depth--; }
  } });

  return { add, toggle, hooks, store, save, say, note, warn, flag, num, on, project, box, usage, args, cmds, openOverlay, closeOverlay, resetAll, speed: world_, get overlay() { return overlay; } };
})();
