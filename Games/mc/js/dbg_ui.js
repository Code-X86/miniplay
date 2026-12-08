'use strict';
// ================= DEBUG TOOLKIT: screen layout =================
// Hide, move and resize the built-in screen parts, and add elements of your own. New elements are decorative for now.
(() => {
  const { add, hooks, store, save, say, note, warn, num } = DBG;
  const PARTS = { hearts: '#hearts', food: '#food', xp: '#xpwrap', hotbar: '#hotbar', crosshair: '#crosshair', chat: '#chatlog', air: '#air', itemname: '#itemname' };
  const TYPES = ['button', 'text', 'panel', 'bar', 'image', 'slot'];
  const clean = () => ({ parts: {}, items: [] });
  let layout = store.ui && store.ui.parts && Array.isArray(store.ui.items) ? store.ui : clean();
  let applied = false, editing = false, picked = null;

  const style = document.createElement('style');
  style.textContent = `
  .dbg-hidden{display:none !important}
  #dbgui{position:fixed;inset:0;z-index:2;pointer-events:none;display:none}
  .dbgel{position:absolute;box-sizing:border-box;color:#fff;font:14px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;overflow:hidden;text-shadow:1px 1px #000}
  .dbgel.button{background:#6b6b6b;border:2px solid #111;box-shadow:inset 2px 2px #aaa,inset -2px -2px #444}
  .dbgel.panel{background:rgba(0,0,0,.5);border:2px solid rgba(255,255,255,.25)}
  .dbgel.bar{background:rgba(0,0,0,.65);border:2px solid #111;justify-content:flex-start}
  .dbgel.bar i{position:absolute;left:0;top:0;bottom:0}
  .dbgel.slot,.dbgel.image{background:rgba(90,90,90,.55);border:2px solid #777}
  .dbgel .ico{transform:scale(1.4)}
  body.dbg-editing #dbgui{z-index:20;pointer-events:auto;display:block;background:rgba(0,0,0,.25)}
  body.dbg-editing .dbgel,body.dbg-editing .dbg-part{outline:2px dashed #3ddc97;cursor:move;pointer-events:auto}
  body.dbg-editing .dbg-part{z-index:21}
  body.dbg-editing #hud{z-index:21}
  .dbg-picked{outline:3px solid #ffd23f !important}
  .dbggrip{position:absolute;right:0;bottom:0;width:12px;height:12px;background:#ffd23f;cursor:nwse-resize;display:none}
  body.dbg-editing .dbgel .dbggrip{display:block}
  #dbgeditbar{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:25;display:none;gap:10px;align-items:center;background:#0e1216;border:2px solid #3ddc97;padding:8px 12px;color:#eee;font:13px system-ui,sans-serif}
  body.dbg-editing #dbgeditbar{display:flex}
  #dbgeditbar button{background:#24303a;border:1px solid #455562;color:#fff;padding:4px 10px;cursor:pointer}`;
  document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'dbgui'; document.body.appendChild(root);
  const bar = document.createElement('div'); bar.id = 'dbgeditbar';
  bar.innerHTML = '<span>Drag to move · yellow corner resizes · wheel resizes built-in parts · Delete removes</span><button type="button">Done</button>';
  document.body.appendChild(bar);
  bar.querySelector('button').onclick = () => DBG.closeOverlay();

  const partEl = name => document.querySelector(PARTS[name]);
  const item = name => layout.items.find(i => i.name === name);
  const part = name => layout.parts[name] || (layout.parts[name] = { x: 0, y: 0, s: 1, hidden: false });
  function persist() { store.ui = layout; save(); }

  function render() {
    for (const name in PARTS) {
      const e = partEl(name), p = applied ? layout.parts[name] : null;
      if (!e) continue;
      e.classList.toggle('dbg-hidden', !!(p && p.hidden));
      // translate and scale are separate from transform, so the game's own centring is left alone
      e.style.translate = p && (p.x || p.y) ? p.x + 'px ' + p.y + 'px' : '';
      e.style.scale = p && p.s !== 1 ? String(p.s) : '';
      e.classList.toggle('dbg-part', editing);
      e.classList.toggle('dbg-picked', editing && picked === name);
    }
    root.textContent = '';
    if (!applied) return;
    for (const it of [...layout.items].sort((m, n) => m.z - n.z)) {
      const e = document.createElement('div');
      e.className = 'dbgel ' + it.type + (editing && picked === it.name ? ' dbg-picked' : '');
      e.dataset.name = it.name;
      Object.assign(e.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px' });
      if (it.color) { if (it.type === 'text') e.style.color = it.color; else if (it.type !== 'bar') e.style.background = it.color; }
      if (it.type === 'button' || it.type === 'text') e.append(document.createTextNode(it.text));
      if (it.type === 'bar') { const fill = document.createElement('i'); fill.style.width = it.value + '%'; fill.style.background = it.color || '#3ddc97'; const t = document.createElement('span'); t.style.cssText = 'position:relative;margin-left:6px'; t.textContent = it.text; e.append(fill, t); }
      if (it.type === 'image') { const d = findItem(it.text); if (d) e.innerHTML = slotInner(stack(d.id, 1)); }
      const grip = document.createElement('span'); grip.className = 'dbggrip'; e.append(grip);
      root.append(e);
    }
  }

  // ---------- edit mode ----------
  let drag = null;
  addEventListener('mousedown', e => {
    if (!editing) return;
    if (e.target.closest('#dbgeditbar')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const own = e.target.closest('.dbgel');
    const name = own ? own.dataset.name : Object.keys(PARTS).find(n => partEl(n) && partEl(n).contains(e.target));
    picked = name || null;
    if (picked) {
      const o = own ? item(picked) : part(picked);
      drag = { o, resize: e.target.classList.contains('dbggrip'), x: e.clientX, y: e.clientY, ox: o.x, oy: o.y, ow: o.w, oh: o.h };
    }
    render();
  }, true);
  addEventListener('mousemove', e => {
    if (!editing || !drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.resize) { drag.o.w = Math.max(16, drag.ow + dx); drag.o.h = Math.max(16, drag.oh + dy); }
    else { drag.o.x = Math.round(drag.ox + dx); drag.o.y = Math.round(drag.oy + dy); }
    render();
  }, true);
  addEventListener('mouseup', () => { if (drag) { drag = null; persist(); } }, true);
  addEventListener('wheel', e => {
    if (!editing || !picked || !PARTS[picked]) return;
    const p = part(picked); p.s = Math.max(0.4, Math.min(3, Math.round((p.s + (e.deltaY < 0 ? 0.1 : -0.1)) * 10) / 10)); render(); persist();
  }, true);
  addEventListener('keydown', e => {
    if (!editing || !picked || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
    e.preventDefault();
    if (PARTS[picked]) part(picked).hidden = true; else layout.items = layout.items.filter(i => i.name !== picked);
    picked = null; render(); persist();
  });
  const editor = {
    open() { editing = true; document.body.classList.add('dbg-editing'); render(); },
    close() { editing = false; drag = null; picked = null; document.body.classList.remove('dbg-editing'); render(); persist(); },
  };

  // ---------- commands ----------
  const known = name => PARTS[name] || item(name);
  const nextName = type => { let n = 1; while (item(type + n)) n++; return type + n; };
  // first spot, working in from the top right, where a new element covers nothing else
  function freeSpot(w, h) {
    for (let x = innerWidth - w - 24; x >= 24; x -= 24) for (let y = 70; y <= innerHeight - h - 140; y += 12) {
      if (!layout.items.some(i => x < i.x + i.w + 8 && x + w + 8 > i.x && y < i.y + i.h + 8 && y + h + 8 > i.y)) return [x, y];
    }
    return [Math.round(innerWidth / 2 - w / 2), Math.round(innerHeight / 3)];
  }
  const HELP = 'hide|show <part>, move or edit, scale <name> <size>, add <type> [text], color <name> <color>, layer <name> up|down, list, remove <name>, clear, reset, save|load <layout>';
  const ACTIONS = ['hide', 'show', 'move', 'edit', 'scale', 'add', 'value', 'color', 'layer', 'list', 'remove', 'clear', 'reset', 'save', 'load'];
  function ui(a) {
    const [act, name, ...rest] = a;
    applied = true;
    if (act === 'hide' || act === 'show') {
      if (!PARTS[name]) return warn('Parts: ' + Object.keys(PARTS).join(', '));
      part(name).hidden = act === 'hide'; say(name + (act === 'hide' ? ' hidden' : ' shown'));
    } else if (act === 'edit' || act === 'move') {
      DBG.openOverlay(editor); say('Edit mode. Press Esc or Done to finish');
    } else if (act === 'scale') {
      if (!known(name)) return warn('Nothing called ' + name);
      const s = num(rest[0], 1.5, 0.3, 4);
      if (PARTS[name]) part(name).s = s; else { const it = item(name); it.w = Math.round(it.w * s); it.h = Math.round(it.h * s); }
      say(name + ' scaled x' + s);
    } else if (act === 'add') {
      if (!TYPES.includes(name)) return warn('Types: ' + TYPES.join(', '));
      if (layout.items.length >= 80) return warn('That is enough elements. Remove some first');
      const text = rest.join(' ').slice(0, 60);
      if (name === 'image' && !findItem(text || 'diamond')) return warn('No block or item called ' + text);
      const size = { button: [140, 36], text: [180, 26], panel: [220, 140], bar: [180, 20], image: [52, 52], slot: [48, 48] }[name];
      const [x, y] = freeSpot(size[0], size[1]), z = 1 + Math.max(0, ...layout.items.map(i => i.z));
      const it = { name: nextName(name), type: name, x, y, w: size[0], h: size[1], z, color: '', value: 60,
        text: text || (name === 'button' ? 'Button' : name === 'text' ? 'Text' : name === 'image' ? 'diamond' : '') };
      layout.items.push(it); say('Added ' + it.name + '. Use /ui edit to drag it');
    } else if (act === 'value') {
      const it = item(name); if (!it || it.type !== 'bar') return warn('Give a bar name, such as /ui value bar1 80');
      it.value = num(rest[0], 60, 0, 100); say(name + ' set to ' + it.value + '%');
    } else if (act === 'color') {
      const it = item(name), c = rest.join(' ');
      if (!it) return warn('Give an element you added, such as button1');
      if (!CSS.supports('color', c)) return warn('Not a color: ' + c);
      it.color = c; say(name + ' is now ' + c);
    } else if (act === 'layer') {
      const it = item(name); if (!it) return warn('Nothing called ' + name);
      const zs = layout.items.map(i => i.z);
      it.z = rest[0] === 'down' ? Math.min(...zs) - 1 : Math.max(...zs) + 1; say(name + ' moved ' + (rest[0] === 'down' ? 'to the back' : 'to the front'));
    } else if (act === 'list') {
      note('Your elements: ' + (layout.items.map(i => i.name).join(', ') || 'none'));
      note('Built-in parts: ' + Object.keys(PARTS).join(', '));
    } else if (act === 'remove') {
      if (!item(name)) return warn('Nothing called ' + name);
      layout.items = layout.items.filter(i => i.name !== name); say('Removed ' + name);
    } else if (act === 'clear') {
      layout.items = []; say('Removed all your elements');
    } else if (act === 'reset') {
      layout = clean(); say('Screen back to normal');
    } else if (act === 'save' && name && name !== '__proto__') {
      store.layouts[name] = JSON.stringify(layout); say('Saved layout ' + name);
    } else if (act === 'load' && Object.prototype.hasOwnProperty.call(store.layouts, name || '')) {
      layout = JSON.parse(store.layouts[name]); say('Loaded layout ' + name);
    } else if (act === 'load') {
      return note('Layouts: ' + (Object.keys(store.layouts).join(', ') || 'none'));
    } else return note('/ui ' + HELP);
    render(); persist();
  }
  add('ui', { group: 'Screen', desc: 'Hide, move, resize or add screen elements', usage: HELP, ask: true, example: 'edit', words: () => ACTIONS, run: ui });

  hooks.frame.push((now, visible) => {
    // a saved layout comes back whenever the debug player is in a world
    if (playing && !applied && DBG.on() && (layout.items.length || Object.keys(layout.parts).length)) { applied = true; render(); }
    const show = applied && visible ? 'block' : '';
    if (root.style.display !== show) root.style.display = show;
  });
  hooks.reset.push(() => { if (applied) { applied = false; render(); root.style.display = ''; } });
})();
