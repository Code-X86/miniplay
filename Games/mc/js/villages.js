'use strict';
// ================= VILLAGES & TRADING =================
// Villages generate in worlds created with world.villages set (older saves keep their terrain untouched). The layout is
// derived from the seed, and each chunk writes only its own part. Villagers appear when the player is near and trade for
// emeralds. Loaded last, so the emerald item gets the next free id and no existing item id moves.

item('emerald', 'Emerald');
paint('emerald', [
  '', '', '',
  '......HHHH......',
  '.....HWLHHH.....',
  '....HWLHHHHH....',
  '....HLLHHHHH....',
  '....HLHHHHHD....',
  '....HHHHHHDD....',
  '....DHHHHDDD....',
  '.....DHHDDD.....',
  '......DDDD......',
], { H: [46, 204, 96], W: [226, 255, 235], L: [128, 240, 164], D: [18, 130, 62] });
IT[ITN.emerald].tile = TILE.emerald;
atlasTex.needsUpdate = true;
B[BL.emerald_ore].drop = ITN.emerald;
// the storage block now packs emeralds rather than ore
for (const r of RECIPES) {
  if (r.out === BL.emerald_block && r.keys) for (const k in r.keys) r.keys[k] = r.keys[k].map(v => v === BL.emerald_ore ? ITN.emerald : v);
  if (r.out === BL.emerald_ore && r.shapeless && r.shapeless.some(a => a.includes(BL.emerald_block))) r.out = ITN.emerald;
}
LOOT.village = [['bread', 1, 4, 3], ['wheat', 2, 8, 2], ['emerald', 1, 4, 2], ['carrot', 1, 5, 2], ['coal', 2, 6, 2], ['iron_ingot', 1, 3, 1], ['torch', 2, 8, 1]];

const VILLAGES = (() => {
  const REG = 14 * CS;   // one possible village per 224 x 224 block region
  const HOME = new Set(['plains', 'meadow', 'forest', 'birch_forest', 'cherry', 'desert', 'taiga', 'snow']);
  const cache = new Map(); let cacheSeed = null;
  const TREE = B.map(b => !!b && (!!b.leaves || /(^|_)(log|wood|stem)$|vine|mushroom|bamboo|bee_nest/.test(b.key)));

  // Footprint, relative to the centre: two streets, six houses (doors face north onto a street), two farms and a well.
  const HOUSES = [[-17, 7], [-8, 7], [8, 7], [17, 7], [-10, 24], [10, 24]];
  const FARMS = [[-14, -7], [13, -7]];
  const STREETS = [[-23, 0, 23, 0], [-16, 17, 16, 17], [0, 0, 0, 17]];
  const LAMPS = [[-22, -2], [22, -2], [-3, -2], [3, 15], [-15, 15], [15, 15]];

  function suitable(x, z) {
    const s = surface(x, z);
    if (!HOME.has(s.b)) return null;
    let lo = s.h, hi = s.h;
    for (let dz = -9; dz <= 27; dz += 9) for (let dx = -22; dx <= 22; dx += 11) {
      const h = heightAt(x + dx, z + dz);
      if (h < lo) lo = h; if (h > hi) hi = h;
      if (hi - lo > 7) return null;
    }
    return lo > SEA && hi < CH - 40 ? { x, z, h: s.h, b: s.b } : null;
  }
  function region(rx, rz) {
    if (cacheSeed !== SEED) { cache.clear(); cacheSeed = SEED; }
    const key = rx + ',' + rz;
    if (cache.has(key)) return cache.get(key);
    let found = null;
    for (let i = 0; i < 10 && !found; i++) {
      const x = rx * REG + 40 + Math.floor(hash3(rx, i, rz, SEED + 2600) * (REG - 80));
      const z = rz * REG + 32 + Math.floor(hash3(rx, i, rz, SEED + 2601) * (REG - 80));
      found = suitable(x, z);
    }
    cache.set(key, found);
    return found;
  }

  function nearest(x, z, rings = 3) {
    const rx = Math.floor(x / REG), rz = Math.floor(z / REG);
    let best = null, bestD = Infinity;
    for (let dz = -rings; dz <= rings; dz++) for (let dx = -rings; dx <= rings; dx++) {
      const v = region(rx + dx, rz + dz);
      if (!v) continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < bestD) { best = v; bestD = d; }
    }
    return best && { ...best, dist: bestD };
  }

  function build(d, cx, cz, v, chests) {
    const bx = cx * CS, bz = cz * CS;
    let top = 0;
    const inside = (x, z) => x >= bx && x < bx + CS && z >= bz && z < bz + CS;
    const idx = (x, y, z) => (y * CS + (z - bz)) * CS + (x - bx);
    const set = (x, y, z, id) => { if (!inside(x, z) || y < 1 || y >= CH) return; d[idx(x, y, z)] = id; if (id && y > top) top = y; };
    const foundation = (x, z, base, id) => {
      if (!inside(x, z)) return;
      for (let y = base - 1; y > base - 14 && y > 0; y--) { const c = d[idx(x, y, z)]; if (c && B[c].solid && !B[c].leaves) break; d[idx(x, y, z)] = id; }
    };
    const clear = (x, z, base, height) => { for (let y = base + 1; y <= base + height; y++) set(x, y, z, 0); };

    const sandy = v.b === 'desert', cold = v.b === 'taiga' || v.b === 'snow';
    const WALL = sandy ? BL.sandstone : cold ? BL.spruce_planks : BL.planks;
    const POST = sandy ? (BL.chiseled_sandstone ?? BL.sandstone) : cold ? BL.spruce_log : BL.log;
    const ROOF = sandy ? (BL.smooth_sandstone ?? BL.sandstone) : cold ? BL.planks : BL.spruce_planks;
    const PATH = sandy ? (BL.smooth_sandstone ?? BL.sandstone) : (BL.coarse_dirt ?? BL.cobble);
    const BASE = sandy ? BL.sandstone : BL.cobble;

    // clear the whole site first: trees (including canopies reaching in from outside), boulders and fallen logs
    for (let z = Math.max(bz, v.z - 17); z < Math.min(bz + CS, v.z + 35); z++) {
      for (let x = Math.max(bx, v.x - 31); x < Math.min(bx + CS, v.x + 32); x++) {
        const h = heightAt(x, z);
        for (let y = h + 1; y < Math.min(CH, h + 34); y++) {
          const c = d[idx(x, y, z)];
          if (c && (TREE[c] || B[c].solid)) d[idx(x, y, z)] = 0;
        }
      }
    }

    for (const [x1, z1, x2, z2] of STREETS) {
      for (let z = v.z + z1 - (z1 === z2 ? 1 : 0); z <= v.z + z2 + (z1 === z2 ? 1 : 0); z++) {
        for (let x = v.x + x1 - (x1 === x2 ? 1 : 0); x <= v.x + x2 + (x1 === x2 ? 1 : 0); x++) {
          if (!inside(x, z)) continue;
          const h = heightAt(x, z), y = Math.max(h, SEA);
          set(x, y, z, h > SEA ? PATH : BL.planks);
          clear(x, z, y, 4);
        }
      }
    }

    HOUSES.forEach(([ox, oz], n) => {
      const hx = v.x + ox, hz = v.z + oz;
      if (hx + 4 < bx || hx - 4 >= bx + CS || hz + 4 < bz || hz - 4 >= bz + CS) return;
      const h = heightAt(hx, hz);
      for (let dz = -4; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) clear(hx + dx, hz + dz, h, 9);
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const x = hx + dx, z = hz + dz, edge = Math.abs(dx) === 3 || Math.abs(dz) === 3, corner = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        foundation(x, z, h, BASE);
        set(x, h, z, edge ? BASE : WALL);
        if (!edge) continue;
        for (let y = h + 1; y <= h + 3; y++) {
          const window_ = y === h + 2 && ((Math.abs(dx) === 3 && Math.abs(dz) <= 1) || (Math.abs(dz) === 3 && Math.abs(dx) === 2));
          set(x, y, z, corner ? POST : window_ ? BL.glass_pane : WALL);
        }
      }
      for (let k = 0; k <= 3; k++) {        // stepped hip roof
        const q = 3 - k;
        for (let dz = -q; dz <= q; dz++) for (let dx = -q; dx <= q; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) === q) set(hx + dx, h + 4 + k, hz + dz, ROOF);
        }
      }
      set(hx, h + 1, hz - 3, DOOR_OF[2]); set(hx, h + 2, hz - 3, BL.oak_door_top);
      foundation(hx, hz - 4, h, BASE); set(hx, h, hz - 4, PATH);
      set(hx - 2, h + 1, hz + 2, n % 3 === 0 ? BL.table : n % 3 === 1 ? BL.bookshelf : BL.furnace);
      set(hx + 2, h + 1, hz - 2, BL.torch);
      set(hx - 2, h + 1, hz - 2, BL.torch);
      if (n % 2 === 0) {
        const x = hx + 2, z = hz + 2;
        set(x, h + 1, z, BL.chest);
        if (inside(x, z)) chests.push([x - bx, h + 1, z - bz, 'village']);
      }
    });

    FARMS.forEach(([ox, oz], n) => {
      const fx = v.x + ox, fz = v.z + oz;
      if (fx + 5 < bx || fx - 5 >= bx + CS || fz + 4 < bz || fz - 4 >= bz + CS) return;
      const h = heightAt(fx, fz), crop = n ? 'carrot' : 'wheat';
      for (let dz = -3; dz <= 3; dz++) for (let dx = -4; dx <= 4; dx++) {
        const x = fx + dx, z = fz + dz, edge = Math.abs(dx) === 4 || Math.abs(dz) === 3;
        clear(x, z, h, 5);
        foundation(x, z, h, BL.dirt);
        if (edge) { set(x, h, z, POST); continue; }
        if (dz === 0) { set(x, h, z, BL.water); set(x, h - 1, z, BL.dirt); continue; }
        set(x, h, z, BL.farmland_wet);
        set(x, h + 1, z, BL[crop + '_stage_' + (1 + Math.floor(hash3(x, 7, z, SEED + 2602) * 3))]);
      }
    });

    {   // well with a roof
      const wx = v.x, wz = v.z - 6;
      if (!(wx + 3 < bx || wx - 3 >= bx + CS || wz + 3 < bz || wz - 3 >= bz + CS)) {
        const h = heightAt(wx, wz);
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          const x = wx + dx, z = wz + dz, inner = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
          clear(x, z, h, 6);
          foundation(x, z, h, BASE);
          if (inner) { for (let y = h - 3; y <= h; y++) set(x, y, z, BL.water); set(x, h - 4, z, BASE); set(x, h + 4, z, ROOF); }
          else { set(x, h, z, BASE); if (Math.max(Math.abs(dx), Math.abs(dz)) === 2 && Math.abs(dx) !== Math.abs(dz)) set(x, h + 1, z, BASE); }
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2) { set(x, h + 1, z, BASE); set(x, h + 2, z, BL.oak_fence); set(x, h + 3, z, BL.oak_fence); set(x, h + 4, z, ROOF); }
          else if (Math.max(Math.abs(dx), Math.abs(dz)) === 2) set(x, h + 4, z, ROOF);
        }
        set(wx, h + 5, wz, BL.lantern);
      }
    }

    for (const [ox, oz] of LAMPS) {
      const x = v.x + ox, z = v.z + oz;
      if (!inside(x, z)) continue;
      const h = heightAt(x, z);
      foundation(x, z, h, BASE);
      set(x, h, z, BASE); set(x, h + 1, z, BL.oak_fence); set(x, h + 2, z, BL.oak_fence); set(x, h + 3, z, BL.lantern);
    }
    return top;
  }

  // true when (x, z) falls on a village site of this world
  function covers(x, z) {
    if (!world || !world.villages || currentDim) return false;
    const v = region(Math.floor(x / REG), Math.floor(z / REG));
    return !!v && Math.abs(x - v.x) < 38 && z > v.z - 24 && z < v.z + 42;
  }

  function place(d, cx, cz, chests) {
    if (!world || !world.villages || currentDim) return 0;
    const bx = cx * CS, bz = cz * CS;
    let top = 0;
    for (let rz = Math.floor((bz - 40) / REG); rz <= Math.floor((bz + CS + 40) / REG); rz++) {
      for (let rx = Math.floor((bx - 40) / REG); rx <= Math.floor((bx + CS + 40) / REG); rx++) {
        const v = region(rx, rz);
        if (!v || v.x + 31 < bx || v.x - 31 >= bx + CS || v.z + 34 < bz || v.z - 17 >= bz + CS) continue;
        top = Math.max(top, build(d, cx, cz, v, chests));
      }
    }
    return top;
  }

  // ---------- villagers ----------
  const JOBS = {
    Farmer: [[['wheat', 12], ['emerald', 1]], [['carrot', 10], ['emerald', 1]], [['emerald', 1], ['bread', 4]], [['emerald', 1], ['bone_meal', 8]], [['emerald', 1], ['seeds', 12]]],
    Toolsmith: [[['coal', 10], ['emerald', 1]], [['iron_ingot', 4], ['emerald', 1]], [['emerald', 4], ['iron_pickaxe', 1]], [['emerald', 3], ['iron_axe', 1]], [['emerald', 12], ['diamond_pickaxe', 1]]],
    Butcher: [[['porkchop', 8], ['emerald', 1]], [['beef', 8], ['emerald', 1]], [['emerald', 1], ['cooked_porkchop', 4]], [['emerald', 1], ['steak', 4]]],
    Fletcher: [[['stick', 24], ['emerald', 1]], [['string', 10], ['emerald', 1]], [['emerald', 1], ['arrow', 12]], [['emerald', 3], ['bow', 1]], [['emerald', 3], ['fishing_rod', 1]]],
    Mason: [[['cobble', 32], ['emerald', 1]], [['emerald', 1], ['glass', 8]], [['emerald', 1], ['lantern', 2]], [['emerald', 2], ['bookshelf', 2]], [['emerald', 2], ['glowstone', 3]]],
    Armorer: [[['leather', 6], ['emerald', 1]], [['diamond', 1], ['emerald', 3]], [['emerald', 5], ['iron_helmet', 1]], [['emerald', 8], ['iron_chestplate', 1]], [['emerald', 6], ['iron_sword', 1]]],
  };
  const JOB_NAMES = Object.keys(JOBS);
  let nextJob = 0;

  function employ(m) {
    if (m.job) return;
    m.job = JOB_NAMES[nextJob++ % JOB_NAMES.length];
    if (m.tag) m.g.remove(m.tag);
    m.tag = nameTag(m.name + ' · ' + m.job); m.tag.position.y = m.def.h + 0.35; m.g.add(m.tag);
  }

  let wait = 1;
  function tick(dt) {
    if ((wait -= dt) > 0) return;
    wait = 2;
    if (!world || !world.villages || currentDim || !gameRule('doMobSpawning')) return;
    const v = nearest(player.pos.x, player.pos.z, 1);
    if (!v || v.dist > 60) return;
    let count = 0;
    for (const m of mobs) if (m.type === 'villager' && Math.hypot(m.pos.x - v.x, m.pos.z - v.z - 8) < 40) { count++; employ(m); }
    if (count >= 6) return;
    const [ox, oz] = HOUSES[count % HOUSES.length];
    const x = v.x + ox, z = v.z + oz - 6;
    if (!chunks.has(ck(Math.floor(x / CS), Math.floor(z / CS)))) return;
    let y = Math.min(CH - 3, heightAt(x, z) + 6);
    while (y > 1 && !isSolid(getBlock(x, y - 1, z))) y--;
    employ(spawnMob('villager', x + 0.5, y, z + 0.5));
  }

  // ---------- trading screen ----------
  const offers = job => JOBS[job].map(([give, get]) => ({ give: [itemId(give[0]), give[1]], get: [itemId(get[0]), get[1]] }))
    .filter(o => o.give[0] !== undefined && o.get[0] !== undefined);

  function trade(offer) {
    const [gid, gn] = offer.give, [tid, tn] = offer.get;
    if (world.mode !== 'creative') {
      if (countItem(gid) < gn) return false;
      takeItem(gid, gn);
    }
    const left = addItem(tid, tn);
    if (left) dropItem(stack(tid, left), player.pos.x, player.pos.y + 1.4, player.pos.z, false);
    sndc('trade', 880, 0.1, 0.3); sndc('', 1320, 0.12, 0.25);
    return true;
  }

  function open(m) {
    employ(m);
    if (screen) closeScreen(true);
    screen = { type: 'trade', craft: [], craftW: 0, cont: null };
    slotEls = [];
    screenEl.innerHTML = '';
    const panel = document.createElement('div'); panel.className = 'panel trade';
    const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; (parent || panel).appendChild(e); return e; };
    el('div', 'ptitle', m.name + ' — ' + m.job);
    const purse = el('div', 'plabel', '');
    const rows = offers(m.job).map(offer => {
      const row = el('div', 'trow');
      const side = ([id, n]) => {
        const box = el('div', 'tside', undefined, row);
        const img = el('img', null, undefined, box); img.src = iconFor(id); img.alt = '';
        el('span', null, n + ' × ' + itemDef(id).n, box);
      };
      side(offer.give); el('div', 'tarrow', '➜', row); side(offer.get);
      const button = el('button', 'tbtn', 'Trade', row);
      button.onclick = () => { if (trade(offer)) refresh(); };
      return { offer, button };
    });
    const refresh = () => {
      purse.textContent = 'Emeralds: ' + countItem(ITN.emerald);
      for (const r of rows) r.button.disabled = world.mode !== 'creative' && countItem(r.offer.give[0]) < r.offer.give[1];
    };
    refresh();
    el('div', 'cnote', 'Press E or Esc to close');
    screenEl.appendChild(panel);
    screenEl.style.display = 'flex';
    document.exitPointerLock();
  }

  const baseInteract = mobInteract;
  mobInteract = function (m, s, d) {
    if (m && m.type === 'villager' && !m.dead) { open(m); return true; }
    return baseInteract(m, s, d);
  };
  const baseParticles = updateParticles;
  updateParticles = function (dt) { baseParticles(dt); tick(dt); };

  function locate() {
    if (!world.villages) return chat('§eThis world was created before villages. Create a new world to find them.');
    const v = nearest(player.pos.x, player.pos.z, 4);
    if (!v || currentDim) return chat('§eNo village found nearby.');
    chat('§aNearest village: ' + v.x + ', ' + v.h + ', ' + v.z + ' §7(' + Math.round(v.dist) + ' blocks)');
  }

  return { place, covers, nearest, locate, open, offers, jobs: JOB_NAMES };
})();
