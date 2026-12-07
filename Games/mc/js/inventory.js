'use strict';
// ================= INVENTORY MODEL =================
const inv = { slots: new Array(36).fill(null), armor: new Array(4).fill(null) }; // 0-8 hotbar, 9-35 main; armour: helmet, chest, legs, boots
let cursor = null, sel = 0, hudDirty = true;
function stack(id, count = 1, dur) { const s = { id, count }; const d = itemDef(id); if (d.dur) s.dur = dur ?? d.dur; return s; }
function sameKind(a, b) { return a && b && a.id === b.id && !a.dur && !b.dur; }
function canAdd(id) { return inv.slots.some(s => !s || (s.id === id && !s.dur && s.count < maxStack(id))); }
function addItem(id, count, dur) {
  const max = maxStack(id);
  if (max > 1 && !dur) for (const i of order()) { const s = inv.slots[i]; if (s && s.id === id && !s.dur && s.count < max) { const mv = Math.min(max - s.count, count); s.count += mv; count -= mv; if (!count) break; } }
  for (const i of order()) { if (!count) break; if (!inv.slots[i]) { const mv = Math.min(max, count); inv.slots[i] = stack(id, mv, dur); count -= mv; } }
  hudDirty = true; refreshScreen();
  return count;
}
function order() { const o = []; for (let i = 0; i < 36; i++) o.push(i); return o; }
function countItem(id) { return inv.slots.reduce((n, s) => n + (s && s.id === id ? s.count : 0), 0); }
function takeItem(id, n = 1) {
  for (let i = 0; i < 36 && n > 0; i++) {
    const s = inv.slots[i]; if (!s || s.id !== id) continue;
    const mv = Math.min(s.count, n); s.count -= mv; n -= mv; if (!s.count) inv.slots[i] = null;
  }
  hudDirty = true; return n;
}
function held() { return inv.slots[sel]; }
function consumeHeld(n = 1) { const s = inv.slots[sel]; if (!s) return; s.count -= n; if (s.count <= 0) inv.slots[sel] = null; hudDirty = true; }
function damageHeld() {
  const s = inv.slots[sel]; if (!s || !s.dur || world.mode === 'creative') return;
  s.dur--; if (s.dur <= 0) { inv.slots[sel] = null; snd(3000, 0.2, 0.5); chat('§7Your ' + itemDef(s.id).n + ' broke!'); }
  hudDirty = true;
}
function moveInto(st, arr, idxs) {
  const max = maxStack(st.id);
  if (max > 1 && !st.dur) for (const i of idxs) { const s = arr[i]; if (s && s.id === st.id && s.count < max) { const mv = Math.min(max - s.count, st.count); s.count += mv; st.count -= mv; if (!st.count) return 0; } }
  for (const i of idxs) if (!arr[i]) { arr[i] = { ...st }; st.count = 0; return 0; }
  return st.count;
}
const range = (a, b) => { const r = []; for (let i = a; i < b; i++) r.push(i); return r; };

// ================= SCREENS =================
let screen = null; // {type, craft, craftW, cont}
const screenEl = document.getElementById('screen'), cursorEl = document.getElementById('cursor'), tipEl = document.getElementById('tip');
let slotEls = [];
function slotInner(s) {
  if (!s) return '';
  const d = itemDef(s.id);
  let h = `<img src="${iconFor(s.id)}">`;
  if (s.count > 1) h += `<b>${s.count}</b>`;
  if (s.dur !== undefined && s.dur < d.dur) { const f = s.dur / d.dur; h += `<i style="width:${Math.round(f * 80)}%;background:hsl(${f * 120},90%,45%)"></i>`; }
  return h;
}
function mkSlot(arr, i, kind, extra) {
  const el = document.createElement('div'); el.className = 'slot' + (kind === 'output' || kind === 'take' ? ' big' : '');
  const ref = { el, arr, i, kind, ...extra };
  el.onmousedown = e => { e.preventDefault(); clickSlot(ref, e.button, e.shiftKey); };
  el.oncontextmenu = e => e.preventDefault();
  el.onmouseenter = () => { const s = ref.kind === 'creative' ? { id: ref.id } : ref.kind === 'output' ? craftResult() : arr[i]; if (s) { tipEl.innerHTML = tipHTML(s); tipEl.style.display = 'block'; } };
  el.onmouseleave = () => tipEl.style.display = 'none';
  slotEls.push(ref);
  return el;
}
function grid(cols, els) { const g = document.createElement('div'); g.className = 'sgrid'; g.style.gridTemplateColumns = `repeat(${cols},44px)`; els.forEach(e => g.appendChild(e)); return g; }
// ================= CHEST LID ANIMATION =================
let chestFx = null, chestLidTex = null;
function chestLidTexture() {
  if (chestLidTex) return chestLidTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 16;
  cv.getContext('2d').drawImage(atlas, tileX(TILE.chest_top), tileY(TILE.chest_top), 16, 16, 0, 0, 16, 16);
  chestLidTex = new THREE.CanvasTexture(cv); chestLidTex.magFilter = THREE.NearestFilter; chestLidTex.minFilter = THREE.NearestFilter;
  return chestLidTex;
}
function chestOpenFx(cont) {
  if (!cont || !cont.at) return;
  if (!chestFx) {
    const group = new THREE.Group();
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.94), new THREE.MeshBasicMaterial({ map: chestLidTexture(), color: 0xc8ae86 }));
    lid.position.set(0, -0.08, -0.47); group.add(lid); scene.add(group);
    chestFx = { group, t: 0, open: false };
  }
  const [x, y, z] = cont.at, cx = x + 0.5, cz = z + 0.5;
  // hinge on the side opposite the chest's front, so the lid opens away from the front face
  const id = getBlock(x, y, z), cdir = B[id] && B[id].chestDir;
  let backX, backZ, yaw;
  if (Number.isInteger(cdir)) {
    const front = HDIR[cdir], back = HDIR[HOPP[cdir]];
    backX = back[0]; backZ = back[1];
    yaw = Math.atan2(-front[0], -front[1]);
  } else {                                   // fallback for an unknown block: hinge away from the player
    let dx = player.pos.x - cx, dz = player.pos.z - cz;
    const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    backX = -dx; backZ = -dz; yaw = Math.atan2(-dx, -dz);
  }
  chestFx.group.position.set(cx + backX * 0.5, y + 1.0, cz + backZ * 0.5);
  chestFx.group.rotation.set(0, yaw, 0);
  chestFx.t = 0; chestFx.open = true; chestFx.group.visible = true;
  if (typeof snd === 'function') snd(190, 0.16, 0.28, x + 0.5, y + 0.7, z + 0.5);
}
function chestCloseFx() { if (chestFx && chestFx.open) { chestFx.open = false; if (typeof snd === 'function') snd(150, 0.12, 0.22, chestFx.group.position.x, chestFx.group.position.y - 0.3, chestFx.group.position.z - 0.5); } }
function tickChestAnim(dt) {
  if (!chestFx || !chestFx.group.visible) return;
  const target = chestFx.open ? 1 : 0;
  chestFx.t += (target - chestFx.t) * Math.min(1, dt * 12);
  if (Math.abs(target - chestFx.t) < 0.005) chestFx.t = target;
  chestFx.group.rotation.x = chestFx.t * 1.68;
  const lit = 0.35 + 0.65 * (typeof dayLight === 'number' ? dayLight : 1);
  chestFx.group.children[0].material.color.setRGB(0.78 * lit, 0.68 * lit, 0.53 * lit);
  if (!chestFx.open && chestFx.t === 0) chestFx.group.visible = false;
}
function openScreen(type, cont) {
  if (screen) closeScreen(true);
  if (type === 'chest') chestOpenFx(cont); else chestCloseFx();
  const creative = world.mode === 'creative' && type === 'inventory';
  screen = { type, cont, craftW: type === 'table' ? 3 : 2 };
  screen.craft = new Array(screen.craftW * screen.craftW).fill(null);
  slotEls = [];
  screenEl.innerHTML = '';
  const panel = document.createElement('div'); panel.className = 'panel';
  const title = t => { const h = document.createElement('div'); h.className = 'ptitle'; h.textContent = t; panel.appendChild(h); };
  const addArmor = () => {
    const lab = document.createElement('div'); lab.className = 'plabel'; lab.textContent = 'Armor'; panel.appendChild(lab);
    panel.appendChild(grid(4, inv.armor.map((_, i) => mkSlot(inv.armor, i, 'armor'))));
  };
  if (creative) {
    title('Creative Inventory');
    const search = document.createElement('input'); search.className = 'search'; search.placeholder = 'Search items...';
    panel.appendChild(search);
    const box = document.createElement('div'); box.className = 'cbox'; panel.appendChild(box);
    const all = [...B.filter(b => b && !b.hidden).map(b => b.id), ...Object.keys(IT).map(Number).filter(id => !IT[id].hidden)];
    const fill = () => {
      box.innerHTML = ''; slotEls = slotEls.filter(r => r.kind !== 'creative');
      const q = search.value.toLowerCase();
      const ids = all.filter(id => itemDef(id).n.toLowerCase().includes(q));
      if (!ids.length) { const n = document.createElement('div'); n.className = 'cempty'; n.textContent = 'No items match "' + search.value + '"'; box.appendChild(n); return; }
      box.appendChild(grid(9, ids.map(id => { const el = mkSlot(null, 0, 'creative', { id }); el.innerHTML = slotInner({ id, count: 1 }); return el; })));
    };
    search.oninput = fill; search.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeScreen(); } }; fill();
    addArmor();
  } else if (type === 'inventory' || type === 'table') {
    title(type === 'table' ? 'Crafting Table' : 'Crafting');
    addArmor();
    const row = document.createElement('div'); row.className = 'crow';
    row.appendChild(grid(screen.craftW, screen.craft.map((_, i) => mkSlot(screen.craft, i, 'craft'))));
    const arrow = document.createElement('div'); arrow.className = 'arrow'; arrow.textContent = '➜'; row.appendChild(arrow);
    row.appendChild(mkSlot(null, 0, 'output'));
    panel.appendChild(row);
  } else if (type === 'furnace') {
    title('Furnace');
    const row = document.createElement('div'); row.className = 'crow';
    const col = document.createElement('div'); col.className = 'fcol';
    col.appendChild(mkSlot(cont.slots, 0, 'normal'));
    const fl = document.createElement('div'); fl.className = 'flame'; fl.innerHTML = '<span></span>'; col.appendChild(fl);
    col.appendChild(mkSlot(cont.slots, 1, 'normal'));
    row.appendChild(col);
    const ar = document.createElement('div'); ar.className = 'arrow prog'; ar.innerHTML = '➜<span>➜</span>'; row.appendChild(ar);
    row.appendChild(mkSlot(cont.slots, 2, 'take'));
    panel.appendChild(row);
  } else if (type === 'chest') {
    title('Chest');
    panel.appendChild(grid(9, range(0, 27).map(i => mkSlot(cont.slots, i, 'normal'))));
  }
  const lab = document.createElement('div'); lab.className = 'plabel'; lab.textContent = 'Inventory'; panel.appendChild(lab);
  panel.appendChild(grid(9, range(9, 36).map(i => mkSlot(inv.slots, i, 'normal'))));
  const hb = grid(9, range(0, 9).map(i => mkSlot(inv.slots, i, 'normal'))); hb.style.marginTop = '8px'; panel.appendChild(hb);
  if (creative) { const del = document.createElement('div'); del.className = 'cnote'; del.textContent = 'Click an item on this grid while holding one to delete it · Shift-click for a full stack'; panel.appendChild(del); }
  screenEl.appendChild(panel);
  screenEl.style.display = 'flex';
  document.exitPointerLock();
  refreshScreen();
}
function closeScreen(noLock) {
  if (!screen) return;
  for (let i = 0; i < screen.craft.length; i++) if (screen.craft[i]) { returnToInv(screen.craft[i]); screen.craft[i] = null; }
  if (cursor) { returnToInv(cursor); cursor = null; }
  screen = null; screenEl.style.display = 'none'; cursorEl.style.display = 'none'; tipEl.style.display = 'none';
  chestCloseFx();
  if (noLock && chestFx) { chestFx.open = false; chestFx.t = 0; chestFx.group.rotation.x = 0; chestFx.group.visible = false; }
  hudDirty = true;
  if (!noLock) lockPointer();
}
function returnToInv(s) {
  const left = addItem(s.id, s.count, s.dur);
  if (left) dropItem({ ...s, count: left }, player.pos.x, player.pos.y + 1.4, player.pos.z, false, lookDir().multiplyScalar(4));
}
function craftResult() { return screen && screen.craft ? matchRecipe(screen.craft, screen.craftW) : null; }
function consumeCraft() { const c = screen.craft; for (let i = 0; i < c.length; i++) if (c[i]) { c[i].count--; if (!c[i].count) c[i] = null; } }
function clickSlot(ref, button, shift) {
  const { arr, i, kind } = ref;
  if (kind === 'creative') {
    if (cursor && !shift) cursor = null;
    else if (shift) addItem(ref.id, maxStack(ref.id));
    else cursor = stack(ref.id, button === 2 ? 1 : maxStack(ref.id));
    return refreshScreen();
  }
  if (kind === 'armor') {
    const cur = arr[i], arm = cursor ? itemDef(cursor.id).armor : null;
    if (cursor && (!arm || arm.slot !== i)) return;
    if (cur && (!itemDef(cur.id).armor || itemDef(cur.id).armor.slot !== i)) return;
    if (!cur && !cursor) return;
    if (!cursor) { cursor = cur; arr[i] = null; }
    else if (!cur) { arr[i] = cursor; cursor = null; }
    else { arr[i] = cursor; cursor = cur; }
    hudDirty = true; return refreshScreen();
  }
  if (kind === 'output') {
    let res = craftResult(); if (!res) return;
    if (shift) {
      for (let n = 0; n < 64 && res; n++) {
        const tmp = inv.slots.map(s => s && { ...s });
        const st = stack(res.id, res.count);
        if (moveInto(st, tmp, range(0, 36))) break;
        inv.slots.splice(0, 36, ...tmp); consumeCraft(); res = craftResult();
      }
    } else {
      if (cursor) { if (cursor.id !== res.id || cursor.dur || cursor.count + res.count > maxStack(res.id)) return; cursor.count += res.count; }
      else cursor = stack(res.id, res.count);
      consumeCraft();
    }
    snd(1500, 0.06, 0.2);
    hudDirty = true; return refreshScreen();
  }
  const s = arr[i];
  if (kind === 'take') {
    if (!s) return;
    if (shift) { const left = moveInto({ ...s }, inv.slots, range(0, 36)); if (left) s.count = left; else arr[i] = null; }
    else if (!cursor) { cursor = s; arr[i] = null; }
    else if (sameKind(cursor, s) && cursor.count + s.count <= maxStack(s.id)) { cursor.count += s.count; arr[i] = null; }
    hudDirty = true; return refreshScreen();
  }
  if (shift) {
    if (!s) return;
    if (arr === inv.slots) { const ar = itemDef(s.id).armor; if (ar && !inv.armor[ar.slot]) { inv.armor[ar.slot] = s; arr[i] = null; hudDirty = true; return refreshScreen(); } }
    let dest, idxs;
    if (arr === inv.slots) {
      if (screen.type === 'chest') { dest = screen.cont.slots; idxs = range(0, 27); }
      else if (screen.type === 'furnace') { dest = screen.cont.slots; idxs = SMELT[s.id] !== undefined ? [0] : fuelOf(s.id) ? [1] : []; }
      else { dest = inv.slots; idxs = i < 9 ? range(9, 36) : range(0, 9); }
    } else { dest = inv.slots; idxs = range(0, 36); }
    const left = moveInto({ ...s }, dest, idxs);
    if (left) s.count = left; else arr[i] = null;
  } else if (button === 0) {
    if (!cursor) { if (s) { cursor = s; arr[i] = null; } }
    else if (!s) { arr[i] = cursor; cursor = null; }
    else if (sameKind(s, cursor) && maxStack(s.id) > 1) { const mv = Math.min(maxStack(s.id) - s.count, cursor.count); s.count += mv; cursor.count -= mv; if (!cursor.count) cursor = null; }
    else { arr[i] = cursor; cursor = s; }
  } else {
    if (!cursor) { if (s) { const h = Math.ceil(s.count / 2); cursor = { ...s, count: h }; s.count -= h; if (!s.count) arr[i] = null; } }
    else if (!s) { arr[i] = { ...cursor, count: 1 }; cursor.count--; if (!cursor.count) cursor = null; }
    else if (sameKind(s, cursor) && s.count < maxStack(s.id)) { s.count++; cursor.count--; if (!cursor.count) cursor = null; }
  }
  hudDirty = true; refreshScreen();
}
function refreshScreen() {
  if (!screen) return;
  for (const r of slotEls) {
    if (r.kind === 'creative') continue;
    const s = r.kind === 'output' ? craftResult() : r.arr[r.i];
    r.el.innerHTML = slotInner(s);
  }
  cursorEl.innerHTML = slotInner(cursor); cursorEl.style.display = cursor ? 'block' : 'none';
}
function updateFurnaceUI() {
  if (!screen || screen.type !== 'furnace') return;
  const f = screen.cont;
  const fl = screenEl.querySelector('.flame span'), pr = screenEl.querySelector('.prog span');
  if (fl) fl.style.height = (f.burn > 0 ? Math.round(f.burn / f.burnMax * 100) : 0) + '%';
  if (pr) pr.style.width = Math.round(f.cook / 10 * 100) + '%';
  // only rebuild slot HTML when the furnace contents actually changed (smelting ticks)
  const sig = f.slots.map(s => s ? s.id + ':' + s.count : '').join('|');
  if (sig !== furnaceSig || screen !== furnaceSigScreen) { furnaceSig = sig; furnaceSigScreen = screen; refreshScreen(); }
}
let furnaceSig = null, furnaceSigScreen = null;
addEventListener('mousemove', e => { cursorEl.style.left = e.clientX - 18 + 'px'; cursorEl.style.top = e.clientY - 18 + 'px'; tipEl.style.left = e.clientX + 14 + 'px'; tipEl.style.top = e.clientY - 28 + 'px'; });
screenEl.addEventListener('mousedown', e => {
  if (e.target !== screenEl || !cursor) return; // click outside panel drops the cursor stack
  const n = e.button === 2 ? 1 : cursor.count;
  dropItem({ ...cursor, count: n }, player.pos.x, player.pos.y + 1.4, player.pos.z, false, lookDir().multiplyScalar(4));
  cursor.count -= n; if (!cursor.count) cursor = null; refreshScreen();
});
screenEl.addEventListener('contextmenu', e => e.preventDefault());

// ================= FURNACES =================
function tickFurnaces(dt) {
  for (const key in world.containers) {
    const f = world.containers[key]; if (f.type !== 'furnace') continue;
    const [inp, fuel, out] = f.slots;
    const res = inp ? SMELT[inp.id] : undefined;
    const canCook = res !== undefined && (!out || (out.id === res && out.count < maxStack(res)));
    if (f.burn > 0) f.burn -= dt;
    if (f.burn <= 0 && canCook && fuel && fuelOf(fuel.id)) { f.burn = f.burnMax = fuelOf(fuel.id); fuel.count--; if (!fuel.count) f.slots[1] = null; }
    if (f.burn > 0 && canCook) {
      f.cook += dt;
      if (f.cook >= 10) { f.cook = 0; inp.count--; if (!inp.count) f.slots[0] = null; if (out) out.count++; else f.slots[2] = stack(res, 1); if (world.mode === 'survival' && typeof gainXP === 'function') gainXP(0.1); }
    } else f.cook = Math.max(0, f.cook - dt * 2);
    const lit = f.burn > 0;
    if (lit !== !!f.lit) {
      const [x, y, z] = key.split(',').map(Number);
      if (chunks.has(ck(x >> 4, z >> 4))) { // unloaded: retry once the chunk is back, so block and state stay in sync
        const cur = getBlock(x, y, z);
        // only remember the state once the furnace block is really there (contents can arrive before the block in old saves)
        if (cur === BL.furnace || cur === BL.furnace_lit) { f.lit = lit; if (cur !== (lit ? BL.furnace_lit : BL.furnace)) setBlock(x, y, z, lit ? BL.furnace_lit : BL.furnace); }
      }
    }
  }
}

// ================= HUD =================
function pixIcon(rows, pal, clipHalf) {
  const w = rows[0].length, h = rows.length, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.' || (clipHalf && x >= Math.ceil(w / 2) && ch !== 'o')) return; if (clipHalf && x >= Math.ceil(w / 2)) ch = 'e'; const c = pal[ch]; if (!c) return; g.fillStyle = c; g.fillRect(x, y, 1, 1); }));
  return cv.toDataURL();
}
const HEART = ['.oo.oo.', 'ohhohho', 'ohhhhho', 'ohhhhho', '.ohhho.', '..oho..', '...o...'];
const FOOD = ['....oo.', '...ohho', '..ohhho', '.ohhhho', 'obohho.', 'obbo...', '.oo....'];
const BUBBLE = ['..ooo..', '.obbbo.', 'obwbbbo', 'obbbbbo', 'obbbbbo', '.obbbo.', '..ooo..'];
const HUDI = {
  heart: pixIcon(HEART, { o: '#300', h: '#e22', e: '#433' }), heartHalf: pixIcon(HEART, { o: '#300', h: '#e22', e: '#433' }, true), heartEmpty: pixIcon(HEART, { o: '#300', h: '#433' }),
  food: pixIcon(FOOD, { o: '#321', h: '#b73', b: '#eee', e: '#433' }), foodHalf: pixIcon(FOOD, { o: '#321', h: '#b73', b: '#eee', e: '#433' }, true), foodEmpty: pixIcon(FOOD, { o: '#321', h: '#433', b: '#666' }),
  bubble: pixIcon(BUBBLE, { o: '#136', b: '#39f', w: '#fff' }),
};
const hotbarEl = document.getElementById('hotbar'), heartsEl = document.getElementById('hearts'), foodEl = document.getElementById('food'), airEl = document.getElementById('air');
const xpWrapEl = document.getElementById('xpwrap'), xpFillEl = document.getElementById('xpfill'), xpLevelEl = document.getElementById('xplevel');
const hotSlots = range(0, 9).map(i => { const el = document.createElement('div'); el.className = 'slot'; hotbarEl.appendChild(el); return el; });
function renderHUD() {
  hotSlots.forEach((el, i) => { el.className = 'slot' + (i === sel ? ' sel' : ''); el.innerHTML = slotInner(inv.slots[i]); });
  const surv = world.mode === 'survival';
  heartsEl.style.display = foodEl.style.display = surv ? 'flex' : 'none';
  xpWrapEl.style.display = surv ? 'flex' : 'none';
  if (surv) {
    const need = xpNeed(player.xpLevel || 0);
    xpFillEl.style.width = Math.max(0, Math.min(100, (player.xp || 0) / need * 100)) + '%';
    xpLevelEl.textContent = player.xpLevel || 0;
    const icons = (v, full, half, empty) => range(0, 10).map(i => `<img src="${v >= i * 2 + 2 ? full : v >= i * 2 + 1 ? half : empty}">`).join('');
    heartsEl.innerHTML = icons(Math.ceil(player.health), HUDI.heart, HUDI.heartHalf, HUDI.heartEmpty);
    heartsEl.classList.toggle('low', player.health <= 4);
    foodEl.innerHTML = icons(Math.ceil(player.hunger), HUDI.food, HUDI.foodHalf, HUDI.foodEmpty);
    const bubbles = Math.ceil(player.air / 1.5);
    airEl.style.display = player.air < 15 ? 'flex' : 'none';
    airEl.innerHTML = range(0, bubbles).map(() => `<img src="${HUDI.bubble}">`).join('');
  } else airEl.style.display = 'none';
  hudDirty = false;
}

// ================= CHAT =================
const chatLog = document.getElementById('chatlog'), chatInput = document.getElementById('chatinput');
let chatOpen = false; const chatHistory = []; let histIdx = 0;
function chat(msg) {
  const line = document.createElement('div');
  line.innerHTML = msg.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c])
    .replace(/§([0-9a-f])([^§]*)/g, (_, c, t) => `<span style="color:${{ 7: '#aaa', e: '#ff5', c: '#f55', a: '#5f5', b: '#5ff', 6: '#fa0', d: '#f5f', f: '#fff' }[c] || '#fff'}">${t}</span>`);
  line.dataset.t = performance.now();
  chatLog.appendChild(line);
  while (chatLog.children.length > 60) chatLog.firstChild.remove();
  chatLog.scrollTop = chatLog.scrollHeight;
}
function openChat(prefix = '') {
  chatOpen = true; chatInput.style.display = 'block'; chatLog.classList.add('open');
  chatInput.value = prefix; document.exitPointerLock();
  setTimeout(() => chatInput.focus(), 0);
}
function closeChat() { chatOpen = false; chatInput.style.display = 'none'; chatLog.classList.remove('open'); chatInput.blur(); lockPointer(); }
chatInput.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { const v = chatInput.value.trim(); if (v) { chatHistory.push(v); histIdx = chatHistory.length; submitChat(v); } closeChat(); }
  else if (e.key === 'Escape') closeChat();
  else if (e.key === 'ArrowUp' && histIdx > 0) { chatInput.value = chatHistory[--histIdx]; }
  else if (e.key === 'ArrowDown') { histIdx = Math.min(chatHistory.length, histIdx + 1); chatInput.value = chatHistory[histIdx] || ''; }
});
function findItem(name) {
  name = name.toLowerCase();
  const all = [...B.filter(Boolean), ...Object.values(IT)];
  return all.find(d => d.key === name || d.n.toLowerCase() === name.replace(/_/g, ' ')) || all.find(d => d.key.includes(name) || d.n.toLowerCase().includes(name.replace(/_/g, ' ')));
}
const COMMANDS = {
  help: () => chat(!devUnlocked ? '§eCommands: /seed, /pos, /spawn, /kill, /clear, /list, /devmode (dev commands)' : '§eCommands: /gamemode <survival|creative>, /time set <day|night|noon|midnight>, /give <item> [n], /tp <x> <y> <z>, /summon <pig|cow|sheep|zombie|skeleton|creeper>, /kill, /heal, /feed, /clear, /seed, /spawn, /killall, /pos, /weather <clear|rain|thunder|snow>'),
  gamemode: a => { const m = (a[0] || '').startsWith('c') || a[0] === '1' ? 'creative' : 'survival'; setGameMode(m); chat('§7Set game mode to ' + m); },
  gm: a => COMMANDS.gamemode(a),
  time: a => { const v = { day: 0.02, noon: 0.25, sunset: 0.48, night: 0.55, midnight: 0.75, sunrise: 0.98 }[a[1]] ?? parseFloat(a[1]); if (isNaN(v)) return chat('§cUsage: /time set day|night|noon|midnight'); time = ((v % 1) + 1) % 1; chat('§7Set the time'); },
  give: a => { const d = findItem(a[0] || ''); if (!d) return chat('§cUnknown item: ' + a[0]); const n = parseInt(a[1]) || 1; const left = addItem(d.id, n); if (left) dropItem(stack(d.id, left), player.pos.x, player.pos.y + 1, player.pos.z); chat(`§7Gave ${n} [${d.n}] to ${playerName}`); },
  tp: a => { const p = player.pos, r = (v, b) => v?.startsWith('~') ? b + (parseFloat(v.slice(1)) || 0) : parseFloat(v); const x = r(a[0], p.x), y = r(a[1], p.y), z = r(a[2], p.z); if ([x, y, z].some(isNaN)) return chat('§cUsage: /tp x y z'); p.set(x, y, z); player.vel.set(0, 0, 0); chat(`§7Teleported to ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`); },
  summon: a => { if (!Object.prototype.hasOwnProperty.call(MOBS, a[0])) return chat('§cUnknown mob. Try: ' + Object.keys(MOBS).join(', ')); const d = lookDir(); spawnMob(a[0], player.pos.x + d.x * 3, player.pos.y + 0.5, player.pos.z + d.z * 3); chat('§7Summoned new ' + MOBS[a[0]].n); },
  kill: () => { player.health = 0; die('fell out of the world... just kidding, used /kill'); },
  killall: () => { const n = mobs.length; [...mobs].forEach(removeMob); chat(`§7Removed ${n} mobs`); },
  heal: () => { player.health = 20; hudDirty = true; chat('§aHealed'); },
  feed: () => { player.hunger = 20; player.saturation = 5; hudDirty = true; chat('§aFed'); },
  clear: () => { inv.slots.fill(null); hudDirty = true; chat('§7Cleared inventory'); },
  seed: () => chat('§7Seed: §a' + SEED),
  pos: () => chat(`§7${player.pos.x.toFixed(1)} ${player.pos.y.toFixed(1)} ${player.pos.z.toFixed(1)}`),
  weather: a => { const m = { clear: 'clear', cloudy: 'cloudy', rain: 'rain', thunder: 'thunder', storm: 'thunder', snow: 'snow' }[(a[0] || '').toLowerCase()]; if (!m || !setWeather(m)) return chat('§cUsage: /weather clear|rain|thunder|snow'); chat('§7Set the weather to ' + m + (S.weather === false ? ' §c(weather disabled in settings)' : '')); },
  spawn: () => { player.pos.set(...player.spawn); player.vel.set(0, 0, 0); chat('§7Teleported to spawn'); },
};
// Dev commands are locked until /devmode and the right code (remembered in this browser).
const FREE_CMDS = new Set(['help', 'devmode', 'seed', 'pos', 'spawn', 'kill', 'clear', 'list', 'tp']);
let devUnlocked = false, devAsking = false;
try { devUnlocked = localStorage.getItem('bc-devmode') === '1'; } catch (e) {}
COMMANDS.devmode = a => {
  if (devUnlocked) return chat('§aDev mode is already on. All commands are unlocked (/help).');
  if (a[0]) return devCode(a[0]);
  devAsking = true; chat('§eEnter the dev code (T to chat):');
};
function devCode(code) {
  devAsking = false;
  if (String(code).trim().toLowerCase() !== 'rubberduck') return chat('§cWrong code.');
  devUnlocked = true; try { localStorage.setItem('bc-devmode', '1'); } catch (e) {}
  chat('§aDev mode on: every command is unlocked. Type /help.');   // local only: there is no server-side limit to lift
}
function submitChat(v) {
  if (devAsking && !v.startsWith('/')) return devCode(v); // the code never goes to chat
  if (v.startsWith('/')) {
    const [cmd, ...args] = v.slice(1).split(/\s+/);
    if (!devUnlocked && Object.prototype.hasOwnProperty.call(COMMANDS, cmd.toLowerCase()) && !FREE_CMDS.has(cmd.toLowerCase())) chat('§cThat is a dev command. Type /devmode first.');
    else if (Object.prototype.hasOwnProperty.call(COMMANDS, cmd.toLowerCase())) COMMANDS[cmd.toLowerCase()](args);
    else chat('§cUnknown command. Type /help for help.');
  } else {
    chat(`<${playerName}> ${v}`);
    // the villagers of this world are quiet, but a few words get a reply
    const l = v.toLowerCase();
    if (/\b(hi|hello|hey)\b/.test(l)) setTimeout(() => chat('§d<Steve_Bot> hey ' + playerName + '! press E to craft, T to chat, /help for commands'), 700);
  }
}
function fadeChat() {
  const now = performance.now();
  for (const el of chatLog.children) {
    const v = chatOpen ? 1 : Math.max(0, Math.min(1, (10000 - (now - el.dataset.t)) / 1000));
    if (el._o !== v) { el._o = v; el.style.opacity = v; }   // fully faded lines cost nothing after the first pass
  }
}

// ================= TOOLTIPS / INFO OVERLAY =================
function tipHTML(s) {
  const d = itemDef(s.id), esc = t => String(t).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
  let h = esc(d.n);
  if (d.dur) { const cur = s.dur ?? d.dur; h += `<br><span style="color:hsl(${cur / d.dur * 120},80%,60%);font-size:12px">Durability: ${cur} / ${d.dur}</span>`; }
  if (d.dmg) h += `<br><span style="color:#5ff;font-size:12px">+${d.dmg} Attack Damage</span>`;
  if (d.food) h += `<br><span style="color:#fa0;font-size:12px">Food: +${d.food} (${(d.food / 2).toFixed(1)} drumsticks)</span>`;
  if (d.armor) h += `<br><span style="color:#9cf;font-size:12px">+${d.armor.points} Armor</span>`;
  if (d.tool && d.tool.type) h += `<br><span style="color:#aaa;font-size:12px">${d.tool.type[0].toUpperCase() + d.tool.type.slice(1)}, tier ${d.tool.tier}</span>`;
  if (isBlockId(s.id) && d.light) h += `<br><span style="color:#ff5;font-size:12px">Light ${d.light}</span>`;
  return h;
}
const infoEl = document.createElement('div');
infoEl.id = 'infohud';
infoEl.style.cssText = 'position:fixed;top:8px;right:10px;z-index:5;pointer-events:none;font:14px monospace;color:#fff;text-shadow:1px 1px 0 #000;text-align:right;background:rgba(0,0,0,.28);padding:4px 8px;border-radius:3px;display:none;white-space:pre';
document.body.appendChild(infoEl);
let infoMode = 0, lastTimeSeen = null, lastWorldSeen = null; // 0 off, 1 compass+day, 2 +coords+biome, 3 +time
try { infoMode = +localStorage.getItem('mc_infoMode') || 0; } catch (e) {}
addEventListener('keydown', e => {
  if (e.code !== 'F4' || chatOpen || screen) return;
  e.preventDefault(); infoMode = (infoMode + 1) % 4;
  try { localStorage.setItem('mc_infoMode', infoMode); } catch (err) {}
  updateInfoHUD();
});
function updateInfoHUD() {
  if (typeof world === 'undefined' || !world || typeof time === 'undefined') return;
  // day counter: count wraps of the day/night cycle (time 0..1, sunrise near 0)
  if (world !== lastWorldSeen || (typeof playing !== 'undefined' && !playing)) { lastWorldSeen = world; lastTimeSeen = null; }
  // only a natural forward wrap (small step past midnight) counts; /time set jumps don't
  if (lastTimeSeen !== null && time < lastTimeSeen - 0.5 && time + 1 - lastTimeSeen < 0.05) world.day = (world.day || 1) + 1;
  lastTimeSeen = time; world.day = world.day || 1;
  if (!infoMode || typeof playing !== 'undefined' && !playing) { infoEl.style.display = 'none'; return; }
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  // yaw 0 looks toward -Z (north)
  const deg = ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360, dir = dirs[Math.round(deg / 45) % 8];
  const strip = []; for (let o = -60; o <= 60; o += 15) { const a = ((deg + o) % 360 + 360) % 360; strip.push(a % 45 === 0 || Math.abs(((a + 22.5) % 45) - 22.5) < 7.5 ? (Math.abs(((a + 22.5) % 45) - 22.5) < 7.5 ? dirs[Math.round(a / 45) % 8].padEnd(2) : '· ') : '· '); }
  let t = `[${strip.join('')}]\n${dir} ${deg.toFixed(0)}°   Day ${world.day}`;
  if (infoMode >= 2) {
    const p = player.pos; t += `\nXYZ ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`;
    try { t += `\nBiome: ${surface(Math.floor(p.x), Math.floor(p.z)).b.replace(/_/g, ' ')}`; } catch (e) {}
  }
  if (infoMode >= 3) {
    const mins = Math.floor(((time * 24 + 6) % 24) * 60), hh = Math.floor(mins / 60), mm = mins % 60;
    t += `\nTime ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${time < 0.5 ? '☀' : '☾'}`;
  }
  infoEl.textContent = t; infoEl.style.display = 'block';
}
setInterval(updateInfoHUD, 200);
