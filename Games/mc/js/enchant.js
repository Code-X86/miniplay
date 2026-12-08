'use strict';
// ================= ENCHANTING =================
// Use a bookshelf while holding a tool, sword or armor piece to spend experience levels on an enchantment.
const ENCHANT = (() => {
  const TYPES = {
    sharp: { n: 'Sharpness', fits: d => d.tool && (d.tool.type === 'sword' || d.tool.type === 'axe') },
    loot: { n: 'Looting', fits: d => d.tool && d.tool.type === 'sword' },
    speed: { n: 'Efficiency', fits: d => d.tool && ['pickaxe', 'axe', 'shovel'].includes(d.tool.type) },
    unbreak: { n: 'Unbreaking', fits: d => !!d.dur },
    guard: { n: 'Protection', fits: d => !!d.armor },
    feather: { n: 'Feather Falling', fits: d => !!d.armor && /_boots$/.test(d.key || '') },
  };
  const ROMAN = ['', 'I', 'II', 'III'];
  const level = (s, id) => (s && s.ench && s.ench[id]) || 0;
  const worn = id => (inv.armor || []).reduce((n, s) => n + level(s, id), 0);
  const eligible = s => !!s && !!itemDef(s.id).dur && Object.values(TYPES).some(t => t.fits(itemDef(s.id)));
  const describe = ench => Object.entries(ench || {}).filter(([id]) => TYPES[id]).map(([id, l]) => TYPES[id].n + ' ' + ROMAN[l]);

  // three offers, fixed until one is taken so closing the screen cannot reroll them
  function offers(s) {
    const d = itemDef(s.id);
    const pool = Object.keys(TYPES).filter(id => TYPES[id].fits(d) && level(s, id) < 3);
    if (!pool.length) return [];
    const roll = mulberry((Math.imul(s.id, 7919) ^ ((world.enchCount | 0) * 104729) ^ SEED) >>> 0);
    return [[1, 2], [2, 5], [3, 9]].map(([cost, need]) => {
      const id = pool[Math.floor(roll() * pool.length)];
      return { id, to: Math.min(3, Math.max(level(s, id) + 1, cost)), cost, need };
    });
  }
  function apply(s, offer) {
    if (world.mode !== 'creative') {
      if (player.xpLevel < offer.need) return false;
      player.xpLevel = Math.max(0, player.xpLevel - offer.cost);
    }
    s.ench = { ...s.ench, [offer.id]: offer.to };
    world.enchCount = (world.enchCount | 0) + 1;
    hudDirty = true;
    sndc('enchant', 660, 0.25, 0.35); setTimeout(() => sndc('', 1320, 0.3, 0.3), 120);
    saveWorld();
    return true;
  }

  function open() {
    const s = held();
    if (!eligible(s)) return false;
    if (screen) closeScreen(true);
    screen = { type: 'enchant', craft: [], craftW: 0, cont: null };
    slotEls = [];
    screenEl.innerHTML = '';
    const panel = document.createElement('div'); panel.className = 'panel trade';
    const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; (parent || panel).appendChild(e); return e; };
    const draw = () => {
      panel.textContent = '';
      el('div', 'ptitle', 'Enchant: ' + itemDef(s.id).n);
      el('div', 'plabel', 'Your level: ' + player.xpLevel + (s.ench ? '  ·  Has: ' + describe(s.ench).join(', ') : ''));
      const list = offers(s);
      if (!list.length) el('div', 'plabel', 'This item cannot be enchanted any further.');
      for (const o of list) {
        const row = el('div', 'trow');
        el('div', 'tside', TYPES[o.id].n + ' ' + ROMAN[o.to], row);
        el('div', 'tneed', 'Needs level ' + o.need + ' · costs ' + o.cost, row);
        const b = el('button', 'tbtn', 'Enchant', row);
        b.disabled = world.mode !== 'creative' && player.xpLevel < o.need;
        b.onclick = () => { if (apply(s, o)) draw(); };
      }
      el('div', 'cnote', 'Press E or Esc to close');
    };
    draw();
    screenEl.appendChild(panel);
    screenEl.style.display = 'flex';
    document.exitPointerLock();
    return true;
  }

  // ---------- effects ----------
  const baseUse = useItem;
  useItem = function () {
    const h = raycast();
    if (h && h.id === BL.bookshelf && !player.sneak && eligible(held())) { swingT = 1; open(); return; }
    baseUse();
  };
  const baseBreak = breakTime;
  breakTime = function (id, s) {
    const t = baseBreak(id, s), l = level(s, 'speed');
    return t > 0 && l && toolOf(s).type === B[id].tool ? t / (1 + 0.5 * l) : t;
  };
  const baseWear = damageHeld;
  damageHeld = function () {
    const l = level(held(), 'unbreak');
    if (l && Math.random() < l / (l + 1)) return;
    baseWear();
  };
  const baseDamage = damageMob;
  damageMob = function (m, amt, fromX, fromZ, byPlayer) {
    const s = byPlayer ? held() : null, alive = !m.dead;
    baseDamage(m, amt + level(s, 'sharp') * 1.25, fromX, fromZ, byPlayer);
    const loot = level(s, 'loot');
    if (loot && alive && m.dead) {
      for (const [key, n] of m.def.drops(m)) if (n > 0 && Math.random() < loot / 3) dropItem(stack(itemId(key), 1), m.pos.x, m.pos.y + 0.5, m.pos.z, true);
    }
  };
  const baseHurt = hurtPlayer;
  hurtPlayer = function (n, fromX, fromZ, source) {
    let cut = Math.min(0.4, worn('guard') * 0.04);
    if (source === 'fall') cut = Math.min(0.8, cut + worn('feather') * 0.2);
    baseHurt(n * (1 - cut), fromX, fromZ, source);
  };

  // ---------- keeping enchantments through pickup and closing screens ----------
  const place = s => {
    const i = inv.slots.indexOf(null);
    if (i < 0) return false;
    inv.slots[i] = s; hudDirty = true; refreshScreen();
    return true;
  };
  const baseReturn = returnToInv;
  returnToInv = function (s) { if (s.ench && place(s)) return; if (s.ench) { dropItem(s, player.pos.x, player.pos.y + 1.4, player.pos.z, false, lookDir().multiplyScalar(4)); return; } baseReturn(s); };
  const baseDropped = updateDropped;
  updateDropped = function (dt) {
    for (const e of droppedItems) {
      if (!e.stack.ench || e.stack.count <= 0 || e.pickupDelay > 0 || player.dead) continue;
      const dx = e.pos.x - player.pos.x, dy = e.pos.y - player.pos.y - 0.8, dz = e.pos.z - player.pos.z;
      if (Math.hypot(dx, dy, dz) < 1.8) {
        if (place({ ...e.stack })) { e.stack = { id: e.stack.id, count: 0 }; sndc('pickup', 2400, 0.05, 0.2); }
        else e.pickupDelay = 1;   // full inventory: leave it, with its enchantments
      }
    }
    baseDropped(dt);
  };

  // ---------- looks ----------
  const baseSlot = slotInner;
  slotInner = function (s) { return baseSlot(s) + (s && s.ench ? '<u class="glint"></u>' : ''); };
  const baseTip = tipHTML;
  tipHTML = function (s) { return baseTip(s) + describe(s && s.ench).map(t => '<br><span style="color:#c9a0ff;font-size:12px">' + t + '</span>').join(''); };

  return { open, offers, apply, level, describe };
})();
