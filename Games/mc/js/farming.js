'use strict';
// ================= FARMING, BEDS, SOIL (round 9) =================
// Crops are ordinary blocks (one id per stage; data.js CROP_DEFS), so they save, sync and mesh with the rest of the world.
// Growth is a local random tick over a registry rebuilt from saved chunks; hydrated farmland nearly doubles the rate.
const FARM = (() => {
  const crops = new Map();                       // "x,y,z" -> [x, y, z]
  const key = (x, y, z) => x + ',' + y + ',' + z;
  const MAX_PLANTS = 4000;
  function add(x, y, z) {
    if (crops.size >= MAX_PLANTS && !crops.has(key(x, y, z))) return;
    crops.set(key(x, y, z), [x, y, z]);
  }
  // scan a finished chunk once (saved farms come back with their crops)
  function scanChunk(c) {
    if (!c || !c.d) return;
    const bx = c.cx * CS, bz = c.cz * CS, top = Math.min(CH, (c.maxY | 0) + 2), d = c.d;
    for (let y = 0; y < top && crops.size < MAX_PLANTS; y++) for (let z = 0; z < CS; z++) {
      const base = (y * CS + z) * CS;
      for (let x = 0; x < CS; x++) { const id = d[base + x]; if (id && B[id].crop) add(bx + x, y, bz + z); }
    }
  }
  const _ocg = onChunkGenerated;
  onChunkGenerated = function (c) { const r = _ocg.apply(this, arguments); scanChunk(c); return r; };
  // keep the registry in step with every edit (placement, growth, harvest, explosions, remote block sync)
  const _sb = setBlock;
  setBlock = function (x, y, z, id) {
    const r = _sb.apply(this, arguments);
    if (r) { const d = B[id]; if (d && d.crop) add(x, y, z); else crops.delete(key(x, y, z)); }
    return r;
  };

  const TILL = () => [BL.grass, BL.dirt, BL.coarse_dirt, BL.moss_block];
  function hydrated(x, y, z) {
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      if (!dx && !dz) continue;
      for (let dy = -1; dy <= 0; dy++) if (isWaterSource(getBlock(x + dx, y + dy, z + dz))) return true;
    }
    return false;
  }
  function grow(x, y, z, id) {
    const d = B[id]; if (!d.crop || d.stage >= 3) return false;
    const next = BL[d.crop + '_stage_' + (d.stage + 1)];
    if (!next) return false;
    setBlock(x, y, z, next);
    if (Math.random() < 0.5 && typeof burstColor === 'function') burstColor(x + 0.5, y + 0.5, z + 0.5, 0x7ac74f, 3);
    return true;
  }

  let tickT = 0;
  function tick(dt) {
    if ((tickT += dt) < 2 || currentDim) return;
    tickT = 0;
    const lit = typeof dayLight === 'number' ? dayLight : 1;
    let n = 0;
    for (const [k, v] of crops) {
      if (++n > 400) break;
      const [x, y, z] = v, id = getBlock(x, y, z);
      if (!id || !B[id].crop) { crops.delete(k); continue; }
      if (B[id].stage >= 3) { crops.delete(k); continue; }
      const below = getBlock(x, y - 1, z);
      if (!B[below] || !B[below].farmland) continue;
      const wet = hydrated(x, y, z), want = wet ? BL.farmland_wet : BL.farmland;
      if (below !== want) setBlock(x, y - 1, z, want);
      const c = chunks.get(ck(x >> 4, z >> 4));
      const light = Math.max(skyAt(x, y + 1, z) * lit, c ? blockLight(x + 0.5, y + 0.5, z + 0.5, nearbyLights(c.cx, c.cz)) : 0);
      if (light < 0.22) continue;                             // daylight or nearby torches / lanterns
      if (Math.random() < (wet ? 0.45 : 0.22)) grow(x, y, z, id);
    }
  }

  // ---- right-click actions ----
  function till(h) {
    if (!h || h.face[1] !== 1) return false;
    if (!TILL().includes(h.id)) return false;
    const up = getBlock(h.x, h.y + 1, h.z);
    if (up && !B[up].replace) return false;
    if (up) setBlock(h.x, h.y + 1, h.z, 0);
    setBlock(h.x, h.y, h.z, BL.farmland);
    if (world.mode === 'survival') damageHeld();
    sndc('dig_soft', 420, 0.09, 0.4, h.x + 0.5, h.y + 0.5, h.z + 0.5);
    if (typeof burstColor === 'function') burstColor(h.x + 0.5, h.y + 1, h.z + 0.5, 0x8a5a34, 4);
    return true;
  }
  function plant(h, s) {
    if (!h || h.face[1] !== 1 || !B[h.id] || !B[h.id].farmland) return false;
    const x = h.x, y = h.y + 1, z = h.z;
    if (getBlock(x, y, z)) return false;
    const kind = s.id === ITN.seeds ? 'wheat' : s.id === ITN.carrot ? 'carrot' : s.id === ITN.potato ? 'potato' : null;
    if (!kind) return false;
    const id = BL[kind + '_stage_0']; if (!id) return false;
    setBlock(x, y, z, id);
    if (world.mode === 'survival') consumeHeld();
    sndc('place', 520, 0.07, 0.3, x + 0.5, y + 0.5, z + 0.5);
    return true;
  }
  function boneMeal(h) {
    if (!h) return false;
    const d = B[h.id]; if (!d || !d.crop || d.stage >= 3) return false;
    const next = BL[d.crop + '_stage_' + Math.min(3, d.stage + (Math.random() < 0.5 ? 1 : 2))];
    if (!next) return false;
    setBlock(h.x, h.y, h.z, next);
    if (world.mode === 'survival') consumeHeld();
    if (typeof burstColor === 'function') burstColor(h.x + 0.5, h.y + 0.5, h.z + 0.5, 0x9fe06a, 8);
    sndc('dig_plant', 620, 0.12, 0.35, h.x + 0.5, h.y + 0.5, h.z + 0.5);
    return true;
  }
  function placeBed(h) {
    if (!h) return false;
    const f = yawDir();
    let x = h.x + h.face[0], y = h.y + h.face[1], z = h.z + h.face[2];
    if (B[h.id].replace) { x = h.x; y = h.y; z = h.z; }
    if (y < 0 || y + 1 >= CH) return false;
    const hx = x + HDIR[f][0], hz = z + HDIR[f][1];
    const foot = BL['bed_foot_' + f], head = BL['bed_head_' + f];
    if (!foot || !head) return false;
    for (const [cx, cz] of [[x, z], [hx, hz]]) {
      const cur = getBlock(cx, y, cz);
      if (cur && !B[cur].replace) return false;
      if (!supportsTop(getBlock(cx, y - 1, cz))) return false;
    }
    if (boxesBlocked(x, y, z, B[foot].boxes) || boxesBlocked(hx, y, hz, B[head].boxes)) return false;
    setBlock(x, y, z, foot); setBlock(hx, y, hz, head);
    if (world.mode === 'survival') consumeHeld();
    placeT = 1;
    sndc('break', 360, 0.12, 0.4, x + 0.5, y + 0.5, z + 0.5);
    return true;
  }
  function sleep(h) {
    if (currentDim) { chat('§cYou can only sleep in the Overworld.'); return true; }
    const bd = B[h.id].bed;
    const fx = h.x - (bd.head ? HDIR[bd.f][0] : 0), fz = h.z - (bd.head ? HDIR[bd.f][1] : 0);
    const night = time > 0.5 || time < 0.02;
    if (!night) { chat('§7You can only sleep at night.'); return true; }
    player.spawn = [fx + 0.5, h.y + 0.6, fz + 0.5];
    time = 0.02;
    chat('§7You slept through the night. Spawn point set.');
    sndc('step_wool', 520, 0.5, 0.45, h.x + 0.5, h.y + 0.5, h.z + 0.5);
    return true;
  }
  function use(h, s, d) {
    if (h && B[h.id] && B[h.id].bed) return sleep(h);
    if (s.id === ITN.bed) return placeBed(h);
    if (d.hoe) return till(h);
    if (s.id === ITN.seeds || s.id === ITN.carrot || s.id === ITN.potato) { if (plant(h, s)) return true; }
    if (s.id === ITN.bone_meal) return boneMeal(h);
    return false;
  }

  return { tick, use, crops, grow, till, plant, boneMeal, placeBed, sleep };
})();
function farmUse(h, s, d) { return FARM.use(h, s, d); }
