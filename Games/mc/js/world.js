'use strict';
const CS = 16, CH = 128, SEA = 32;
let saveKey = 'blockcraft2';   // the active world's storage key (js/worlds.js)
let world = null, SEED = 0;
const chunks = new Map();
let occRev = 0;   // bumps when a block edit can change what the cave-occlusion flood can reach (mesher.js CULL)
const ck = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
// ---- dimensions (js/dimension.js): 0 overworld, 1 nether, 2 end. world.edits is ALWAYS the overworld's table (old saves);
// other dimensions keep theirs in world.dims[d].edits. Containers share world.containers, keyed "x,y,z" (overworld), "n:x,y,z", "e:x,y,z".
// world.dim = the dimension world.player / world.items (untagged) belong to; dropped items of other dimensions carry d: 1|2.
let currentDim = 0;
const DIM_KEY = ['', 'n:', 'e:'];
let dimItemStash = [];   // saved dropped items of the dimensions we are not in: {x, y, z, s, d}
function curEdits() { if (!currentDim) return world.edits; const ds = (world.dims ||= {}); return ((ds[currentDim] ||= {}).edits ||= {}); }
function contKey(x, y, z) { return DIM_KEY[currentDim] + x + ',' + y + ',' + z; }

function hasSave() { try { return !!localStorage.getItem(saveKey); } catch (e) { return false; } }
// /gamerule: per-world switches (saved with the world); missing = default
const GAMERULES = { keepInventory: false, doDaylightCycle: true, doMobSpawning: true, doWeatherCycle: true, waterFlow: true, doFireTick: true };
function gameRule(k) { const r = typeof world !== 'undefined' && world && world.rules; return r && typeof r[k] === 'boolean' ? r[k] : GAMERULES[k]; }
function newWorld(seed, mode) { world = { seed, mode, edits: {}, containers: {}, player: null, time: 0.25, mobs: [], items: [], dims: {}, dim: 0, villages: true }; SEED = seed; currentDim = 0; dimItemStash = []; }
function loadSave() {
  try { world = JSON.parse(localStorage.getItem(saveKey)); } catch (e) { world = null; }
  if (!world || typeof world !== 'object' || typeof world.seed !== 'number') { console.warn('save unreadable, starting a new world'); newWorld((Math.random() * 1e9) | 0, 'survival'); return false; }
  delete world.mp;   // stale session flag that an earlier build could leave in a save
  world.containers ||= {}; world.edits ||= {}; world.mode ||= 'survival';
  if (!world.dims || typeof world.dims !== 'object') world.dims = {};
  currentDim = world.dim === 1 || world.dim === 2 ? world.dim : 0; world.dim = currentDim;
  SEED = world.seed;
}
let saveT = null, saveFailed = false, lastSaveAt = 0;
function saveWorld(now) {
  if (!world) return;
  const f = () => {
    world.player = playerSaveData(); world.time = time;
    world.dim = currentDim;
    world.items = droppedItems.map(e => currentDim ? { x: e.pos.x, y: e.pos.y, z: e.pos.z, s: e.stack, d: currentDim } : { x: e.pos.x, y: e.pos.y, z: e.pos.z, s: e.stack }).concat(dimItemStash);
    try { localStorage.setItem(saveKey, JSON.stringify(world)); saveFailed = false; if (typeof WORLDS !== 'undefined') WORLDS.touch(); }
    catch (e) { console.warn('save failed', e); if (!saveFailed && typeof chat === 'function') chat('§cCould not save the world (browser storage full?)'); saveFailed = true; }
  };
  const run = () => { lastSaveAt = performance.now(); f(); };
  if (now) { clearTimeout(saveT); saveT = null; run(); return; }
  const idle = () => { if (typeof playing === 'undefined' || playing) run(); }; // skip if the world was quit meanwhile (quit saves itself)
  if (saveT) return; // a deferred save is already pending
  // periodic/edit saves are throttled (JSON.stringify of the world hitches) and run when idle
  const delay = Math.max(1500, 20000 - (performance.now() - lastSaveAt));
  saveT = setTimeout(() => { saveT = null; if (typeof requestIdleCallback === 'function') requestIdleCallback(idle, { timeout: 3000 }); else idle(); }, delay);
}

// ================= TERRAIN SHAPE =================
// Minecraft-1.18-style: continentalness / erosion / peaks-valleys fields mapped through splines,
// domain-warped for organic coastlines, terraced cliffs in mountains, carved river valleys and lakes.
const spline = (pts, v) => {
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v < pts[i][0]) {
    const a = pts[i - 1], b = pts[i], t = (v - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
  }
  return pts[pts.length - 1][1];
};
const CONT_SPL = [[0, -24], [0.28, -16], [0.36, -6], [0.41, 0], [0.46, 3], [0.56, 7], [0.66, 13], [0.8, 20], [1, 24]];
// Smooth, expensive fields are sampled on a 4-block lattice (cached) and bilinearly interpolated;
// sharp features (terraces, river channels, lakes) are applied per column on top.
const LAT = 4, latCache = new Map(); let latSeed = null;
function lattice(gx, gz) {
  if (latSeed !== SEED) { latCache.clear(); latSeed = SEED; }
  const k = (gx + 32768) * 65536 + (gz + 32768);
  let L = latCache.get(k);
  if (L) return L;
  if (latCache.size > 150000) latCache.clear();
  const x = gx * LAT, z = gz * LAT;
  const wx = x + (fbm2(x / 190, z / 190, 2, SEED + 700) - 0.5) * 110, wz = z + (fbm2(x / 190, z / 190, 2, SEED + 701) - 0.5) * 110;
  const cont = fbm2(wx / 420, wz / 420, 4, SEED);
  const ero = fbm2(wx / 300, wz / 300, 3, SEED + 600);
  const pv = 1 - Math.abs(fbm2(wx / 150, wz / 150, 4, SEED + 200) * 2 - 1);
  const land = sstep(0.4, 0.52, cont);
  let h = SEA + spline(CONT_SPL, cont);
  const mnt = land * sstep(0.5, 0.36, ero);                          // low erosion => mountains
  h += mnt * pv * pv * 50 + mnt * 6;                                  // peaks & valleys ridges
  const flat = sstep(0.55, 0.7, ero);                                 // high erosion => gentle plains
  h += (fbm2(x / 56, z / 56, 3, SEED + 100) - 0.5) * (6 + 16 * (1 - ero)) * (0.35 + land * 0.65) * (1 - flat * 0.6);
  L = new Float32Array([h, mnt, land,
    fbm2(wx / 280, wz / 280, 3, SEED + 800),                          // river noise (river at 0.5 contour)
    0.006 + 0.004 * noise2(x / 90, z / 90, SEED + 801),                // river width
    fbm2(x / 110, z / 110, 2, SEED + 900),                            // lakes
    fbm2(x / 350, z / 350, 3, SEED + 400), fbm2(x / 300, z / 300, 3, SEED + 500), fbm2(x / 170, z / 170, 2, SEED + 450)]);
  latCache.set(k, L);
  return L;
}
const _F = new Float32Array(9);
function fields(x, z) {
  const gx = Math.floor(x / LAT), gz = Math.floor(z / LAT), tx = (x - gx * LAT) / LAT, tz = (z - gz * LAT) / LAT;
  const a = lattice(gx, gz), b = lattice(gx + 1, gz), c = lattice(gx, gz + 1), d = lattice(gx + 1, gz + 1);
  for (let i = 0; i < 9; i++) { const ab = a[i] + (b[i] - a[i]) * tx; _F[i] = ab + (c[i] + (d[i] - c[i]) * tx - ab) * tz; }
  return _F;
}
function terrain(x, z) {
  const F = fields(x, z), mnt = F[1], land = F[2];
  let h = F[0];
  if (mnt > 0.25 && h > SEA + 12) {                                   // terraced cliffs
    const s = 6, f = h / s, fi = Math.floor(f), ter = (fi + sstep(0.3, 0.7, f - fi)) * s;
    h += (ter - h) * Math.min(1, (mnt - 0.25) * 2.5) * 0.85;
  }
  // winding rivers along the 0.5 contour of a warped noise; valleys widen into sloping banks
  let riv = 0;
  const rd = Math.abs(F[3] - 0.5), w = F[4];
  if (rd < 0.035 && land > 0) {
    const t = sstep(w, 0.035, rd), bed = SEA - 2 - Math.max(0, 1 - rd / w) * 3;
    const hn = bed + (h - bed) * (t * (0.35 + 0.65 * t));
    riv = (1 - t) * land;
    h += (hn - h) * land;
  }
  const lk = F[5];                                                    // scattered lowland lakes
  if (lk > 0.68 && mnt < 0.3 && h > SEA - 3) {
    const t = sstep(0.68, 0.74, lk);
    h += (SEA - 4 - h) * t * (1 - mnt * 3); if (t > 0.5) riv = Math.max(riv, 0.6);
  }
  return { h: Math.max(4, Math.min(CH - 24, Math.floor(h))), riv, mnt, t: F[6], hu: F[7], v: F[8] };
}
function heightAt(x, z) { return currentDim && typeof dimHeightAt === 'function' ? dimHeightAt(x, z) : terrain(x, z).h; }
function surface(x, z) {
  const T = terrain(x, z), t = T.t, hu = T.hu, v = T.v;
  let h = T.h, b;
  if (T.riv > 0.3 && h <= SEA + 1) b = t < 0.38 ? 'frozen_ocean' : 'river';
  else if (h < SEA - 1) b = t < 0.38 ? 'frozen_ocean' : 'ocean';
  else if (h <= SEA + 1 && t < 0.6) b = 'beach';
  else if (t > 0.58 && hu < 0.5) b = 'desert';
  else if (t < 0.39) b = 'snow';
  else if (h > 82 || (T.mnt > 0.55 && h > 64)) b = 'mountain';
  else if (t < 0.47) b = 'taiga';
  else if (hu > 0.58 && t > 0.5 && h <= SEA + 5) b = 'swamp';
  else if (v > 0.6 && h > SEA + 5) b = 'cherry';
  else if (hu > 0.52) b = v < 0.42 ? 'birch_forest' : 'forest';
  else if (v < 0.42) b = 'meadow';
  else b = 'plains';
  if (b === 'swamp' && noise2(x / 6, z / 6, SEED + 460) > 0.62) h = SEA - 1;   // shallow pools
  return { h, b, riv: T.riv, t };
}
// Ravines: rare, winding deep cracks. Returns 0..1 (1 = centre line) or 0 outside.
function ravineAt(x, z) {
  const m = noise2(x / 380, z / 380, SEED + 1401);
  if (m < 0.66) return 0;
  const wx = x + (noise2(x / 60, z / 60, SEED + 1402) - 0.5) * 40;
  const dd = Math.abs(noise2(wx / 150, z / 150, SEED + 1400) - 0.5), w = 0.012 + 0.006 * noise2(x / 40, z / 40, SEED + 1403);
  if (dd >= w) return 0;
  return (1 - dd / w) * sstep(0.66, 0.72, m);
}
const FLOWERS = {
  meadow: ['flower_red', 'flower_yellow', 'cornflower', 'allium', 'tulip_pink', 'tulip_orange', 'blue_orchid'],
  plains: ['flower_yellow', 'flower_red', 'cornflower', 'tulip_orange'],
  forest: ['flower_red', 'flower_yellow', 'allium'],
  birch_forest: ['allium', 'tulip_pink', 'cornflower', 'flower_yellow'],
  cherry: ['tulip_pink', 'allium', 'flower_yellow', 'tulip_pink'],
  swamp: ['blue_orchid'], taiga: ['cornflower'], mountain: ['cornflower', 'flower_yellow'],
};

// ================= CHUNK GENERATION =================
function genChunk(cx, cz) {
  if (currentDim && typeof genDimChunk === 'function') { const g = genDimChunk(cx, cz); return finishChunk(cx, cz, g.d, g.maxY, g.chests); }
  const d = new Uint16Array(CS * CS * CH), bx = cx * CS, bz = cz * CS;
  const I = (x, y, z) => (y * CS + z) * CS + x;
  // cave density fields sampled on a coarse 4x4x4 grid and interpolated
  const G = 5, GG = G * G, GY = CH / 4 + 1, cheese = new Float32Array(G * G * GY), sp1 = new Float32Array(G * G * GY), sp2 = new Float32Array(G * G * GY);
  for (let gy = 0; gy < GY; gy++) for (let gz = 0; gz < G; gz++) for (let gx = 0; gx < G; gx++) {
    const i = (gy * G + gz) * G + gx, wx = bx + gx * 4, wy = gy * 4, wz = bz + gz * 4;
    cheese[i] = noise3(wx / 40, wy / 24, wz / 40, SEED + 50) * 0.62 + noise3(wx / 16, wy / 12, wz / 16, SEED + 51) * 0.38;
    sp1[i] = noise3(wx / 34, wy / 20, wz / 34, SEED + 60);
    sp2[i] = noise3(wx / 34, wy / 20, wz / 34, SEED + 61);
  }
  // trilinear cave-field sample, straight-line indexing (no per-call closures): the hot inner loop of world generation
  const samp = (a, x, y, z) => {
    const fx = x * 0.25, fy = y * 0.25, fz = z * 0.25;
    const x0 = Math.min(G - 2, fx | 0), y0 = Math.min(GY - 2, fy | 0), z0 = Math.min(G - 2, fz | 0);
    const tx = fx - x0, ty = fy - y0, tz = fz - z0;
    const b = (y0 * G + z0) * G + x0;
    const p0 = a[b] + (a[b + 1] - a[b]) * tx, p1 = a[b + G] + (a[b + G + 1] - a[b + G]) * tx;
    const q0 = a[b + GG] + (a[b + GG + 1] - a[b + GG]) * tx, q1 = a[b + GG + G] + (a[b + GG + G + 1] - a[b + GG + G]) * tx;
    const A = p0 + (p1 - p0) * tz, B = q0 + (q1 - q0) * tz;
    return A + (B - A) * ty;
  };
  // column info on a padded grid so features from neighbouring chunks overhang consistently
  const P = 5, PW = CS + 2 * P, pc = new Array(PW * PW);
  for (let z = 0; z < PW; z++) for (let x = 0; x < PW; x++) pc[z * PW + x] = surface(bx + x - P, bz + z - P);
  const colAt = (x, z) => pc[(z + P) * PW + x + P];
  for (let z = 1 - P; z < CS + P - 1; z++) for (let x = 1 - P; x < CS + P - 1; x++) {
    const c = colAt(x, z), wx = bx + x, wz = bz + z, h = c.h, b = c.b;
    const sl = Math.max(Math.abs(colAt(x + 1, z).h - h), Math.abs(colAt(x - 1, z).h - h), Math.abs(colAt(x, z + 1).h - h), Math.abs(colAt(x, z - 1).h - h));
    let top = BL.grass, fill = BL.dirt;
    if (b === 'ocean' || b === 'frozen_ocean') { top = fill = h < SEA - 6 ? BL.gravel : BL.sand; }
    else if (b === 'river') { const n = noise2(wx / 5, wz / 5, SEED + 810); top = fill = h >= SEA ? BL.sand : n < 0.33 ? BL.clay : n < 0.6 ? BL.gravel : BL.sand; }
    else if (b === 'beach' || b === 'desert') { top = fill = BL.sand; }
    else if (b === 'snow') { top = BL.snow; }
    else if (b === 'swamp') { if (h < SEA) top = noise2(wx / 4, wz / 4, SEED + 811) < 0.5 ? BL.clay : BL.dirt; else if (noise2(wx / 5, wz / 5, SEED + 813) > 0.6) top = BL.moss_block; }   // boggy moss mats
    else if (b === 'taiga') { if (noise2(wx / 7, wz / 7, SEED + 812) > 0.66) top = BL.moss_block; else if (noise2(wx / 6, wz / 6, SEED + 814) > 0.68) top = BL.coarse_dirt; }   // moss + podzol-like coarse dirt
    else if (b === 'mountain') { if (h > 88) top = BL.snow; else if (hash2(wx, wz, 8) < 0.5) { top = BL.stone; fill = BL.stone; } }
    if (h > SEA + 2 && sl >= 3 && top !== BL.snow) { top = fill = hash2(wx, wz, SEED + 13) < 0.15 ? BL.gravel : BL.stone; }  // cliffs expose rock
    else if (h > 96 && sl < 3) top = BL.snow;
    if ((b === 'ocean' || b === 'river') && noise2(wx / 9, wz / 9, SEED + 1600) > 0.7) top = fill = BL.clay;   // underwater clay beds
    else if (b === 'ocean' && h < SEA - 3 && noise2(wx / 13, wz / 13, SEED + 1601) > 0.68) top = fill = top === BL.sand ? BL.gravel : BL.sand;
    c.top = top; c.fill = fill; c.sl = sl;
    c.rav = (h > SEA + 3 && c.riv < 0.1) ? ravineAt(wx, wz) : 0;
  }
  let maxY = SEA + 1;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = bx + x, wz = bz + z, col = colAt(x, z), h = col.h, b = col.b, top = col.top, fill = col.fill, rav = col.rav;
    if (h > maxY) maxY = h;
    for (let y = 0; y <= Math.max(h, SEA); y++) {
      let id;
      if (y === 0 || (y < 3 && hash3(wx, y, wz, SEED) < 0.5)) id = BL.bedrock;
      else if (y < h - 3) id = (b === 'desert' && y >= h - 7) ? BL.sandstone : BL.stone;
      else if (y < h) id = fill;
      else if (y === h) id = top;
      else id = (y === SEA && (b === 'frozen_ocean' || b === 'snow')) ? BL.ice : BL.water;
      if (id !== BL.water && id !== BL.bedrock && id !== BL.ice && y >= 4 && (y < h - 4 || (h > SEA + 2 && y <= h))) {
        const th = 0.7 + (y > h - 10 ? 0.07 : 0);
        if (samp(cheese, x, y, z) > th || (Math.abs(samp(sp1, x, y, z) - 0.5) < 0.035 && Math.abs(samp(sp2, x, y, z) - 0.5) < 0.045))
          id = y <= 10 ? BL.lava : 0;
      }
      if (rav > 0 && y >= 7 && id !== BL.bedrock && rav > Math.pow((h + 1 - y) / (h - 6), 0.7) * 0.92) id = y <= 10 ? BL.lava : 0;   // ravine: wide at top, narrow at the bottom
      d[I(x, y, z)] = id;
    }
    if (b === 'ocean' && col.t > 0.55 && h >= SEA - 10 && h < SEA - 1) {               // warm shallow reefs
      const n = noise2(wx / 5, wz / 5, SEED + 1610);
      if (n > 0.52) {
        const cid = noise2(wx / 11, wz / 11, SEED + 1611) > 0.5 ? BL.coral_red : BL.coral_blue;
        const ch = Math.min(SEA - 2 - h, ((n - 0.52) * 10 + hash2(wx, wz, SEED + 1612) * 2) | 0);
        for (let y = h; y <= h + ch; y++) d[I(x, y, z)] = cid;
      }
    } else if (b === 'frozen_ocean' && col.riv < 0.3) {                                    // icebergs
      const n = noise2(wx / 16, wz / 16, SEED + 1620) * 0.8 + noise2(wx / 5, wz / 5, SEED + 1621) * 0.2;
      if (n > 0.64) {
        const up = Math.min(22, ((n - 0.64) * 70) | 0), dn = Math.max(h + 1, SEA - 2 - (((n - 0.64) * 50) | 0));
        for (let y = dn; y <= SEA + up; y++) d[I(x, y, z)] = (y === SEA + up && up > 2) ? BL.snow : BL.packed_ice;
        if (SEA + up > maxY) maxY = SEA + up;
      }
    }
  }
  // ore veins and dirt/gravel pockets
  const rr = mulberry((Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ SEED) >>> 0);
  const vein = (id, n, size, maxY, minY = 1) => {
    for (let v = 0; v < n; v++) {
      let x = rr() * 16, y = minY + rr() * (maxY - minY), z = rr() * 16;
      for (let s = 0; s < size; s++) {
        const xi = x | 0, yi = y | 0, zi = z | 0;
        if (xi >= 0 && xi < 16 && zi >= 0 && zi < 16 && yi > 0 && yi < CH && d[I(xi, yi, zi)] === BL.stone) d[I(xi, yi, zi)] = id;
        x += rr() * 2 - 1; y += rr() * 2 - 1; z += rr() * 2 - 1;
      }
    }
  };
  vein(BL.coal_ore, 16, 10, 110); vein(BL.iron_ore, 10, 7, 64); vein(BL.gold_ore, 3, 6, 32);
  vein(BL.diamond_ore, 1, 6, 16); vein(BL.gravel, 4, 25, 90); vein(BL.dirt, 4, 25, 90); vein(BL.clay, 2, 14, SEA, SEA - 12);
  let anyRav = false; for (let z = 0; z < CS && !anyRav; z++) for (let x = 0; x < CS; x++) if (colAt(x, z).rav > 0) { anyRav = true; break; }
  if (anyRav) { vein(BL.iron_ore, 6, 7, 60); vein(BL.gold_ore, 3, 6, 34); vein(BL.coal_ore, 6, 10, 90); }   // ravine walls are rich
  vein(BL.andesite, 2, 34, 80); vein(BL.diorite, 2, 30, 80); vein(BL.granite, 2, 30, 80);   // igneous blobs (after the older veins so existing ore layouts are unchanged)
  vein(BL.emerald_ore, 1, 3, 40, 4);
  decorateCaves(d, bx, bz, colAt);
  placeGeodes(d, cx, cz);

  // ---------- features: trees, boulders, fallen logs, plants ----------
  // force: overwrite air, plants, liquids and leaves (trunks/rocks); otherwise only air and replaceable plants
  const set = (x, y, z, id, force) => {
    if (x < 0 || x >= CS || z < 0 || z >= CS || y < 1 || y >= CH) return;
    const i = I(x, y, z), cur = d[i];
    if (cur === 0 || B[cur].replace || (force && (!B[cur].solid || B[cur].leaves))) d[i] = id;
    if (y > maxY) maxY = y;
  };
  const leafBlob = (x, y, z, rx, ry, id, s) => {
    const RX = Math.ceil(rx), RY = Math.ceil(ry);
    if (x + RX < 0 || x - RX >= CS || z + RX < 0 || z - RX >= CS) return;
    for (let dy = -RY; dy <= RY; dy++) for (let dz = -RX; dz <= RX; dz++) for (let dx = -RX; dx <= RX; dx++) {
      const q = (dx * dx + dz * dz) / (rx * rx) + (dy * dy) / (ry * ry);
      if (q <= 1 - hash3(bx + x + dx, y + dy, bz + z + dz, s) * 0.45 * q) set(x + dx, y + dy, z + dz, id);
    }
  };
  const trunk = (x, z, y0, y1, id) => { for (let y = y0; y <= y1; y++) set(x, y, z, id, true); };
  const oak = (x, h, z, th, wx, wz) => {
    for (let ly = h + th - 2; ly <= h + th + 1; ly++) {
      const rad = ly >= h + th ? 1 : 2;
      for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) === rad && Math.abs(dz) === rad && ((rad === 1 && ly === h + th + 1) || hash3(wx + dx, ly, wz + dz, SEED) < 0.5)) continue;
        set(x + dx, ly, z + dz, BL.leaves);
      }
    }
    trunk(x, z, h + 1, h + th, BL.log);
  };
  const bigOak = (x, h, z, wx, wz) => {
    const th = 7 + ((hash2(wx, wz, SEED + 20) * 4) | 0), nb = 3 + ((hash2(wx, wz, SEED + 21) * 3) | 0);
    trunk(x, z, h + 1, h + th, BL.log);
    leafBlob(x, h + th + 1, z, 3.4, 2.4, BL.leaves, SEED + 22);
    for (let k = 0; k < nb; k++) {
      const a = hash2(wx + k, wz, SEED + 23) * 6.283, len = 3 + ((hash2(wx, wz + k, SEED + 24) * 2) | 0);
      let px = x, py = h + th - 3 + ((hash2(wx - k, wz, SEED + 25) * 3) | 0), pz = z;
      for (let s = 1; s <= len; s++) { px = x + Math.round(Math.cos(a) * s); pz = z + Math.round(Math.sin(a) * s); if (s % 2 === 0) py++; set(px, py, pz, BL.log, true); }
      leafBlob(px, py + 1, pz, 2.4, 1.6, BL.leaves, SEED + 26 + k);
    }
  };
  const birch = (x, h, z, wx, wz) => {
    const th = 6 + ((hash2(wx, wz, SEED + 30) * 4) | 0);
    for (let ly = h + th - 3; ly <= h + th + 1; ly++) {
      const rad = ly >= h + th ? 1 : 2;
      for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) === rad && Math.abs(dz) === rad && (rad === 1 || hash3(wx + dx, ly, wz + dz, SEED + 31) < 0.6)) continue;
        set(x + dx, ly, z + dz, BL.birch_leaves);
      }
    }
    trunk(x, z, h + 1, h + th, BL.birch_log);
  };
  const cherry = (x, h, z, wx, wz) => {
    const th = 5 + ((hash2(wx, wz, SEED + 40) * 3) | 0), a = hash2(wx, wz, SEED + 41) * 6.283;
    const ox = Math.round(Math.cos(a) * 2), oz = Math.round(Math.sin(a) * 2);
    let px = x, pz = z;
    for (let y = h + 1; y <= h + th; y++) {           // gently leaning, curved trunk
      const f = (y - h) / th; px = x + Math.round(ox * f * f); pz = z + Math.round(oz * f * f);
      set(px, y, pz, BL.cherry_log, true);
    }
    const cy = h + th + 1;
    leafBlob(px, cy, pz, 4.3, 1.7, BL.cherry_leaves, SEED + 42);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {  // drooping blossom curtains
      const q = dx * dx + dz * dz;
      if (q < 9 || q > 17) continue;
      const hh = hash3(bx + px + dx, cy, bz + pz + dz, SEED + 43);
      if (hh < 0.35) { set(px + dx, cy - 2, pz + dz, BL.cherry_leaves); if (hh < 0.12) set(px + dx, cy - 3, pz + dz, BL.cherry_leaves); }
    }
  };
  // style 0: classic layered cone, 1: slim column (radius 1 with sparse skirts), 2: pine (bare trunk, small high crown)
  const spruce = (x, h, z, th, leaf = BL.spruce_leaves, style = 0) => {
    const top = h + th + 2, lo = style === 2 ? top - 4 : h + (style === 1 ? 2 : 3);
    for (let ly = lo; ly <= top + 1; ly++) {
      let rad = ly >= top ? (ly === top + 1 ? 0 : 1) : ((top - ly) % 2 === 0 ? 1 : 2);
      if (style === 1 && rad === 2) rad = (top - ly) % 4 === 1 ? 2 : 1;
      if (style === 2 && ly === lo) rad = 1;
      for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
        if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (style === 1 && rad === 2 && (Math.abs(dx) === 2 || Math.abs(dz) === 2) && hash3(bx + x + dx, ly, bz + z + dz, SEED + 51) < 0.45) continue;
        set(x + dx, ly, z + dz, leaf);
      }
    }
    trunk(x, z, h + 1, top, BL.spruce_log);
  };
  // hanging vines under a canopy: for leaf columns within radius R, dangle 1..4 vine blocks from the lowest leaf
  const vines = (x, z, y0, y1, R, wx, wz) => {
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const lx = x + dx, lz = z + dz; if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) continue;
      const hh = hash2(wx + dx, wz + dz, SEED + 28); if (hh > 0.42) continue;
      let ly = -1; for (let y = y0; y <= y1; y++) { const id = d[I(lx, y, lz)]; if (id && B[id].leaves) { ly = y; break; } }
      if (ly < 0 || d[I(lx, ly - 1, lz)] !== 0) continue;
      const len = 1 + ((hh * 9.5) | 0) % 4;
      for (let y = ly - 1; y >= ly - len && d[I(lx, y, lz)] === 0; y--) d[I(lx, y, lz)] = BL.vine;
    }
  };
  const megaSpruce = (x, h, z, wx, wz) => {    // 2x2 trunk, tall layered cone
    const th = 15 + ((hash2(wx, wz, SEED + 50) * 8) | 0), top = h + th, base = h + 5;
    for (let ly = base; ly <= top + 1; ly++) {
      const f = (top - ly) / (top - base), rad = ly > top ? 0.5 : 1.2 + f * 3.6 * (((top - ly) % 3 === 0) ? 0.7 : 1);
      const R = Math.ceil(rad);
      for (let dz = -R; dz <= R + 1; dz++) for (let dx = -R; dx <= R + 1; dx++) {
        const ex = dx <= 0 ? dx : dx - 1, ez = dz <= 0 ? dz : dz - 1;
        if (ex * ex + ez * ez <= rad * rad) set(x + dx, ly, z + dz, BL.spruce_leaves);
      }
    }
    for (let k = 0; k < 4; k++) trunk(x + (k & 1), z + (k >> 1), h, top, BL.spruce_log);
  };
  const boulder = (x, h, z, wx, wz, mossy) => {
    const r = 1.3 + hash2(wx, wz, SEED + 60) * 1.3, R = Math.ceil(r);
    if (x + R < 0 || x - R >= CS || z + R < 0 || z - R >= CS) return;
    for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy * 1.4 + dz * dz > r * r + hash3(wx + dx, dy, wz + dz, SEED + 61)) continue;
      const hh = hash3(wx + dx, h + dy, wz + dz, SEED + 62);
      set(x + dx, h + dy, z + dz, mossy && (dy >= 0 || hh < 0.3) && hh < 0.75 ? BL.mossy_cobble : hh < 0.4 ? BL.cobble : BL.stone, true);
    }
  };
  const fallenLog = (x, h, z, wx, wz, id) => {
    const len = 3 + ((hash2(wx, wz, SEED + 70) * 3) | 0), ax = hash2(wx, wz, SEED + 71) < 0.5;
    for (let s = 0; s < len; s++) {
      const lx = ax ? x + s : x, lz = ax ? z : z + s;
      if (lx >= CS + P - 1 || lz >= CS + P - 1 || colAt(lx, lz).h !== h) return;
    }
    for (let s = 0; s < len; s++) {
      const lx = ax ? x + s : x, lz = ax ? z : z + s;
      set(lx, h + 1, lz, id, true);
      if (hash2(wx + s, wz, SEED + 72) < 0.4) set(lx, h + 2, lz, BL.moss_block);
    }
  };
  const TREE = { forest: 0.05, birch_forest: 0.055, taiga: 0.045, snow: 0.02, cherry: 0.022, swamp: 0.018, plains: 0.004, meadow: 0.002, mountain: 0.008 };
  for (let z = -P + 1; z < CS + P - 1; z++) for (let x = -P + 1; x < CS + P - 1; x++) {
    const wx = bx + x, wz = bz + z, inside = x >= 0 && x < CS && z >= 0 && z < CS;
    const col = colAt(x, z), h = col.h, b = col.b, topId = col.top;
    if (b === 'swamp' && h < SEA && h >= SEA - 3 && inside && col.rav <= 0 && d[I(x, SEA, z)] === BL.water && d[I(x, SEA + 1, z)] === 0 && hash2(wx, wz, SEED + 16) < 0.09) { d[I(x, SEA + 1, z)] = BL.lily_pad; continue; }
    if (h <= SEA || h > CH - 30 || col.rav > 0) continue;
    const r = hash2(wx, wz, SEED + 9), groundOk = topId === BL.grass || topId === BL.snow || topId === BL.moss_block || topId === BL.dirt;
    let dens = TREE[b] || 0;
    if (b === 'mountain' && h >= 84) dens = 0;
    if (b === 'forest' || b === 'birch_forest' || b === 'taiga') dens *= 0.45 + noise2(wx / 24, wz / 24, SEED + 90) * 1.1;  // groves and clearings
    if (r < dens && groundOk && col.sl < 3) {
      const r2 = hash2(wx, wz, SEED + 10), th = 4 + ((r2 * 3) | 0);
      if (b === 'taiga' || b === 'snow' || (b === 'mountain' && hash2(wx, wz, 3) < 0.6)) {
        const r5 = hash2(wx, wz, SEED + 14);
        if (b === 'taiga' && r2 < 0.22 && x < CS + P - 2 && z < CS + P - 2 && colAt(x + 1, z).h === h && colAt(x, z + 1).h === h && colAt(x + 1, z + 1).h === h) megaSpruce(x, h, z, wx, wz);
        else if (b === 'taiga' && r2 > 0.9) birch(x, h, z, wx, wz);                                                  // the odd birch among the conifers
        else if (b === 'taiga') spruce(x, h, z, 3 + ((r5 * 6) | 0) + (r2 > 0.7 ? 3 : 0), noise2(wx / 30, wz / 30, SEED + 15) > 0.62 || r5 > 0.85 ? BL.pale_spruce_leaves : BL.spruce_leaves,
          r5 < 0.2 ? 1 : r5 > 0.82 && r2 > 0.6 ? 2 : 0);
        else spruce(x, h, z, th);
      } else if (b === 'birch_forest') { if (r2 < 0.8) birch(x, h, z, wx, wz); else oak(x, h, z, th, wx, wz); }
      else if (b === 'cherry') cherry(x, h, z, wx, wz);
      else if (b === 'forest') { if (r2 < 0.14) bigOak(x, h, z, wx, wz); else if (r2 < 0.32) birch(x, h, z, wx, wz); else oak(x, h, z, th, wx, wz); }
      else if (b === 'swamp') { oak(x, h, z, th, wx, wz); leafBlob(x, h + th - 1, z, 3.2, 1, BL.leaves, SEED + 27); vines(x, z, h + th - 3, h + th + 1, 4, wx, wz); }
      else if (b === 'plains' || b === 'meadow') { if (r2 < 0.35) bigOak(x, h, z, wx, wz); else oak(x, h, z, th, wx, wz); }
      else oak(x, h, z, th, wx, wz);
      if (inside && d[I(x, h, z)] === BL.grass) d[I(x, h, z)] = BL.dirt;
      continue;
    }
    const r3 = hash2(wx, wz, SEED + 11);
    if (r3 < (b === 'taiga' ? 0.006 : 0.0025) && col.sl < 3 && (b === 'taiga' || b === 'forest' || b === 'birch_forest' || b === 'mountain' || b === 'plains' || b === 'meadow' || b === 'snow')) {
      boulder(x, h, z, wx, wz, b !== 'snow' && b !== 'mountain'); continue;
    }
    if (r3 > 0.9965 && groundOk && (b === 'forest' || b === 'birch_forest' || b === 'taiga')) {
      fallenLog(x, h, z, wx, wz, b === 'birch_forest' ? BL.birch_log : b === 'taiga' ? BL.spruce_log : BL.log); continue;
    }
    if (!inside || d[I(x, h + 1, z)] !== 0) continue;
    const top = d[I(x, h, z)];
    if (b === 'desert' && top === BL.sand && r < 0.006) {
      const ch = 1 + ((hash2(wx, wz, SEED + 11) * 3) | 0);
      for (let y = h + 1; y <= h + ch; y++) set(x, y, z, BL.cactus, true);
      continue;
    }
    if (h === SEA && (top === BL.grass || top === BL.sand || top === BL.dirt) && r3 > 0.8) {   // sugar cane at the water's edge
      const wet = (x > 0 && d[I(x - 1, SEA, z)] === BL.water) || (x < CS - 1 && d[I(x + 1, SEA, z)] === BL.water) ||
                  (z > 0 && d[I(x, SEA, z - 1)] === BL.water) || (z < CS - 1 && d[I(x, SEA, z + 1)] === BL.water);
      if (wet) { const ch = 1 + ((hash2(wx, wz, SEED + 12) * 3) | 0); for (let y = h + 1; y <= h + ch; y++) set(x, y, z, BL.sugar_cane); continue; }
    }
    if (b === 'desert' && top === BL.sand && r > 0.992) { set(x, h + 1, z, BL.dead_bush); continue; }
    if (b === 'swamp' && (top === BL.dirt || top === BL.clay) && r > 0.97) { set(x, h + 1, z, BL.dead_bush); continue; }
    if (top !== BL.grass && top !== BL.moss_block && top !== BL.coarse_dirt) continue;
    const rm = hash2(wx, wz, SEED + 17);
    if (rm < (b === 'swamp' ? 0.035 : b === 'taiga' ? 0.02 : b === 'forest' ? 0.006 : 0)) { set(x, h + 1, z, hash2(wx, wz, SEED + 20) < (b === 'swamp' ? 0.45 : 0.3) ? BL.red_mushroom : BL.brown_mushroom); continue; }
    if (top === BL.coarse_dirt && hash2(wx, wz, SEED + 18) > 0.3) { if (hash2(wx, wz, SEED + 19) < 0.35) set(x, h + 1, z, BL.fern); continue; }
    const r2 = hash2(wx, wz, SEED + 77), fp = noise2(wx / 9, wz / 9, SEED + 910);
    const pal = FLOWERS[b];
    let fch = 0;
    if (pal) {
      if (b === 'meadow') fch = fp > 0.4 ? 0.55 : 0.08;
      else if (b === 'cherry' || b === 'birch_forest') fch = fp > 0.6 ? 0.3 : 0.02;
      else if (b === 'swamp') fch = fp > 0.65 ? 0.2 : 0.01;
      else fch = fp > 0.72 ? 0.3 : 0.012;
    }
    if (r2 < fch) {
      const k = hash2(wx, wz, SEED + 78) < 0.2 ? (hash2(wx, wz, SEED + 79) * pal.length) | 0 : ((noise2(wx / 14, wz / 14, SEED + 920) * pal.length * 1.7) | 0) % pal.length;
      set(x, h + 1, z, BL[pal[k]]);
      continue;
    }
    const r4 = hash2(wx, wz, SEED + 80);
    const grassP = b === 'plains' ? 0.22 : b === 'meadow' ? 0.4 : b === 'swamp' ? 0.12 : b === 'taiga' ? 0.06 : 0.1;
    const fernP = b === 'taiga' ? 0.14 : b === 'swamp' ? 0.12 : b === 'forest' || b === 'birch_forest' ? 0.04 : b === 'mountain' ? 0.02 : 0;
    if (r4 < grassP) set(x, h + 1, z, BL.tall_grass);
    else if (r4 < grassP + fernP) set(x, h + 1, z, BL.fern);
    else if ((b === 'plains' || b === 'forest') && r4 > 0.9985) set(x, h + 1, z, BL.pumpkin);
  }
  // natural water colour by biome (data.js WATER_PAL): swamps muddy-green, warm seas and
  // desert shores turquoise, woodland ponds slightly murky; oceans / rivers / plains stay clean. Wells (structures) stay clean.
  // Biome borders: the biome is read at a noise-warped neighbour (up to 4 blocks away) so colour fronts wander organically
  // instead of tracing the biome grid, and swamp meets clean water through a murky band; the mesher blends the rest.
  const wcOf = c => c.b === 'swamp' ? 2 : (c.b === 'ocean' || c.b === 'beach' || c.b === 'desert') && c.t > 0.6 ? 3
    : (c.b === 'forest' || c.b === 'birch_forest' || c.b === 'taiga' || c.b === 'cherry') ? 4 : 0;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const col = colAt(x, z), wx = bx + x, wz = bz + z;
    const ox = Math.round((fbm2(wx * 0.07, wz * 0.07, 2, SEED + 191) - 0.5) * 9), oz = Math.round((fbm2(wx * 0.07, wz * 0.07, 2, SEED + 293) - 0.5) * 9);
    const w0 = wcOf(col), w1 = wcOf(colAt(Math.max(-4, Math.min(CS + 3, x + ox)), Math.max(-4, Math.min(CS + 3, z + oz))));
    const wc = w0 === w1 ? w0 : (w0 | w1) === 2 ? 4 : w1;
    if (!wc) continue;
    for (let y = Math.max(1, col.h - 2); y <= SEA; y++) { const i = I(x, y, z); if (d[i] === BL.water) d[i] = WATER_ID[wc * 9]; }
  }
  const chests = [];
  maxY = Math.max(maxY, placeStructures(d, cx, cz, chests));
  if (typeof VILLAGES !== 'undefined') maxY = Math.max(maxY, VILLAGES.place(d, cx, cz, chests));
  return finishChunk(cx, cz, d, maxY, chests);
}
// apply saved edits, pre-fill structure loot, heightmap + lights, register (shared by every dimension's generator)
function finishChunk(cx, cz, d, maxY, chests) {
  const bx = cx * CS, bz = cz * CS, I = (x, y, z) => (y * CS + z) * CS + x;
  const ed = curEdits()[cx + ',' + cz];
  if (ed) for (const k in ed) { d[+k] = ed[k]; const y = Math.floor(+k / (CS * CS)); if (y > maxY) maxY = y; }
  for (const [x, y, z, kind] of chests) {                     // pre-fill structure loot (only once; looted/broken chests stay that way)
    const key = contKey(bx + x, y, bz + z);
    if (d[I(x, y, z)] === BL.chest && !world.containers[key]) world.containers[key] = { type: 'chest', slots: lootFor(kind, bx + x, y, bz + z) };
  }
  const c = { cx, cz, d, hm: new Uint8Array(CS * CS), lights: [], maxY: Math.min(CH - 1, maxY + 1), meshed: false, dirty: false, mesh: null, wmesh: null };
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) computeHM(c, x, z);
  computeLights(c);
  chunks.set(ck(cx, cz), c);
  onChunkGenerated(c);
  return c;
}
// ---------- cave decoration: lush caves, dripstone caves, glowing mushrooms ----------
function decorateCaves(d, bx, bz, colAt) {
  const I = (x, y, z) => (y * CS + z) * CS + x;
  const rock = id => id === BL.stone || id === BL.dirt || id === BL.gravel || id === BL.coal_ore || id === BL.iron_ore || id === BL.clay;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = bx + x, wz = bz + z, top = Math.min(colAt(x, z).h - 5, CH - 3);
    const lush = noise2(wx / 70, wz / 70, SEED + 1200) > 0.64, drip = !lush && noise2(wx / 60, wz / 60, SEED + 1300) > 0.66;
    for (let y = 5; y < top; y++) {
      if (d[I(x, y, z)] !== 0) continue;
      const below = d[I(x, y - 1, z)], above = d[I(x, y + 1, z)];
      if (rock(below)) {                                                    // cave floor
        const r = hash3(wx, y, wz, SEED + 1210);                             // only pay for decoration on real cave surfaces
        if (lush) {
          d[I(x, y - 1, z)] = BL.moss_block;
          if (r < 0.05) d[I(x, y, z)] = BL.glow_mushroom;
          else if (r < 0.2) d[I(x, y, z)] = BL.tall_grass;
          else if (r < 0.23 && d[I(x, y + 1, z)] === 0) { d[I(x, y, z)] = BL.leaves; d[I(x, y + 1, z)] = BL.leaves; }   // azalea-like bush
        } else if (drip) {
          if (r < 0.6) d[I(x, y - 1, z)] = BL.dripstone_block;
          if (r < 0.1) { const n = 1 + ((r * 20) | 0); for (let k = 0; k < n && d[I(x, y + k, z)] === 0; k++) d[I(x, y + k, z)] = BL.pointed_dripstone; }
        } else if (r < 0.004) d[I(x, y, z)] = BL.glow_mushroom;
      } else if (rock(above)) {                                             // cave ceiling
        const r = hash3(wx, y, wz, SEED + 1210);
        if (lush) {
          if (r < 0.5) d[I(x, y + 1, z)] = BL.moss_block;
          if (r < 0.06) { const n = 1 + ((hash3(wx, y, wz, SEED + 1211) * 4) | 0); for (let k = 0; k < n && y - k > 4 && d[I(x, y - k, z)] === 0; k++) d[I(x, y - k, z)] = BL.glow_berries; }
        } else if (drip) {
          if (r < 0.6) d[I(x, y + 1, z)] = BL.dripstone_block;
          if (r < 0.16) { const n = 1 + ((hash3(wx, y, wz, SEED + 1311) * 3) | 0); for (let k = 0; k < n && y - k > 4 && d[I(x, y - k, z)] === 0; k++) d[I(x, y - k, z)] = BL.pointed_dripstone; }
        }
      }
    }
  }
}
// ---------- amethyst geodes (origins in this and neighbouring chunks, clipped to this chunk) ----------
function placeGeodes(d, cx, cz) {
  const bx = cx * CS, bz = cz * CS;
  for (let ncz = cz - 1; ncz <= cz + 1; ncz++) for (let ncx = cx - 1; ncx <= cx + 1; ncx++) {
    if (hash2(ncx, ncz, SEED + 1500) > 0.04) continue;
    const ox = ncx * CS + 4 + ((hash2(ncx, ncz, SEED + 1501) * 8) | 0), oz = ncz * CS + 4 + ((hash2(ncx, ncz, SEED + 1502) * 8) | 0);
    const oy = 12 + ((hash2(ncx, ncz, SEED + 1503) * 26) | 0), R = 4.2 + hash2(ncx, ncz, SEED + 1504) * 1.6, Ri = Math.ceil(R + 0.5);
    if (surface(ox, oz).h < oy + R + 5) continue;
    for (let y = oy - Ri; y <= oy + Ri; y++) for (let z = oz - Ri; z <= oz + Ri; z++) for (let x = ox - Ri; x <= ox + Ri; x++) {
      const lx = x - bx, lz = z - bz;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || y < 3) continue;
      const q = Math.hypot(x - ox, (y - oy) * 1.15, z - oz) + (hash3(x, y, z, SEED + 1505) - 0.5) * 0.5;
      if (q > R) continue;
      const i = (y * CS + lz) * CS + lx;
      if (q > R - 1) d[i] = BL.calcite;
      else if (q > R - 2) d[i] = BL.amethyst_block;
      else d[i] = q > R - 3 && hash3(x, y, z, SEED + 1506) < 0.14 ? BL.amethyst_cluster : 0;
    }
  }
}
// ---------- surface structures: cabins, wells, ruins, lighthouses, desert pyramids ----------
// Deterministic per chunk origin; every chunk builds the parts of neighbouring structures that fall inside it.
function placeStructures(d, cx, cz, chests) {
  const bx = cx * CS, bz = cz * CS; let top = 0;
  for (let ncz = cz - 1; ncz <= cz + 1; ncz++) for (let ncx = cx - 1; ncx <= cx + 1; ncx++) {
    if (hash2(ncx, ncz, SEED + 1700) > 0.05) continue;
    const ox = ncx * CS + 5 + ((hash2(ncx, ncz, SEED + 1701) * 6) | 0), oz = ncz * CS + 5 + ((hash2(ncx, ncz, SEED + 1702) * 6) | 0);
    const s = surface(ox, oz), b = s.b, h = s.h, v = hash2(ncx, ncz, SEED + 1703);
    if (h <= SEA || h > CH - 30 || ravineAt(ox, oz) > 0) continue;
    if (typeof VILLAGES !== 'undefined' && VILLAGES.covers(ox, oz)) continue;   // villages keep their ground to themselves
    let type = null, r = 3;
    if (b === 'desert') { type = 'pyramid'; r = 6; }
    else if (b === 'beach') type = 'lighthouse';
    else if (b === 'plains' || b === 'meadow' || b === 'forest' || b === 'birch_forest' || b === 'cherry') type = v < 0.6 ? 'cabin' : 'well';
    else if (b === 'taiga' || b === 'mountain' || b === 'snow' || b === 'swamp') type = 'ruins';
    if (!type) continue;
    let lo = h, hi = h;
    for (const [ax, az] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const hh = heightAt(ox + ax, oz + az); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
    if (hi - lo > 4 || lo < SEA - 1) continue;
    const W = (dx, y, dz, id) => {
      const lx = ox + dx - bx, lz = oz + dz - bz;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || y < 1 || y >= CH) return;
      d[(y * CS + lz) * CS + lx] = id; if (y > top) top = y;
    };
    const A = (dx, y, dz) => W(dx, y, dz, 0);
    const chest = (dx, y, dz, kind) => { W(dx, y, dz, BL.chest); const lx = ox + dx - bx, lz = oz + dz - bz; if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) chests.push([lx, y, lz, kind]); };
    const foundation = (dx, dz, id) => {                                   // fill down to solid ground
      const lx = ox + dx - bx, lz = oz + dz - bz;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) return;
      for (let y = h - 1; y > h - 12 && y > 0; y--) { const i = (y * CS + lz) * CS + lx, c = d[i]; if (c && B[c].solid && !B[c].leaves) break; d[i] = id; }
    };
    const clearAbove = (R, H) => { for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) for (let y = h + 1; y <= h + H; y++) A(dx, y, dz); };
    const hs = (a, b2, k) => hash3(ox + a, k, oz + b2, SEED + 1710);
    if (type === 'cabin') {
      // spruce-plank cabin: log frame, gabled oak-stair roof (ridge along x) with a slab ridge cap, glass-pane windows,
      // cobblestone chimney topped by a campfire, and a fenced front porch
      clearAbove(5, 11);
      const ST = STAIRS_OF.oak_stairs, WALL = BL.spruce_planks;
      for (let dz = -5; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        foundation(dx, dz, BL.cobble); W(dx, h, dz, dz < -3 ? BL.planks : BL.cobble);
        if (dz < -3) continue;
        const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3, corner = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        if (!edge) { W(dx, h, dz, BL.planks); continue; }
        for (let y = h + 1; y <= h + 3; y++) {
          const win = y === h + 2 && ((Math.abs(dz) === 3 && Math.abs(dx) === 2) || (Math.abs(dx) === 3 && Math.abs(dz) <= 1));
          W(dx, y, dz, corner ? BL.log : win ? BL.glass_pane : WALL);
        }
        if (Math.abs(dz) === 3) W(dx, h + 4, dz, BL.log);                   // eave beam on the long walls
      }
      for (let k = 0; k <= 3; k++) for (let dz = -3 + k; dz <= 3 - k; dz++) { W(-3, h + 4 + k, dz, WALL); W(3, h + 4 + k, dz, WALL); }   // gable ends
      W(-3, h + 5, 0, BL.glass_pane); W(3, h + 5, 0, BL.glass_pane);         // attic windows
      for (let dx = -4; dx <= 4; dx++) {                                    // roof: stairs step up from both eaves, slab on the ridge
        for (let k = 0; k <= 3; k++) { W(dx, h + 4 + k, -4 + k, ST[3]); W(dx, h + 4 + k, 4 - k, ST[2]); }
        W(dx, h + 8, 0, BL.oak_slab);
      }
      for (let y = h + 1; y <= h + 9; y++) W(2, y, 2, BL.cobble);            // chimney (fireplace furnace in front)
      W(2, h + 10, 2, BL.campfire);
      W(0, h + 1, -3, DOOR_OF[2]); W(0, h + 2, -3, BL.oak_door_top);      // doorway with a closed oak door
      for (let dx = -3; dx <= 3; dx++) if (dx !== 0) W(dx, h + 1, -5, BL.oak_fence);   // porch railing with a gap at the steps
      W(-3, h + 1, -4, BL.oak_fence); W(3, h + 1, -4, BL.oak_fence);
      W(-3, h + 2, -5, BL.oak_fence); W(3, h + 2, -5, BL.oak_fence); W(-1, h + 3, -4, BL.lantern_hanging);   // corner posts, porch lantern under the eave
      W(-2, h + 1, 2, BL.table); W(-2, h + 1, -2, BL.torch); W(-2, h + 2, 2, BL.lantern); W(2, h + 1, 1, BL.furnace); chest(2, h + 1, -2, 'cabin');
    } else if (type === 'well') {
      clearAbove(2, 6);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        foundation(dx, dz, BL.cobble);
        const inner = Math.abs(dx) <= 1 && Math.abs(dz) <= 1, post = Math.abs(dx) === 2 && Math.abs(dz) === 2;
        if (inner) { for (let y = h - 3; y <= h; y++) W(dx, y, dz, BL.water); W(dx, h - 4, dz, BL.cobble); }
        else { W(dx, h, dz, BL.cobble); W(dx, h + 1, dz, BL.mossy_cobble); }
        if (post) { W(dx, h + 2, dz, BL.oak_fence); W(dx, h + 3, dz, BL.oak_fence); }
        W(dx, h + 4, dz, BL.stone_bricks);
      }
      W(0, h + 5, 0, BL.stone_bricks); W(0, h + 3, 0, BL.lantern_hanging);
    } else if (type === 'ruins') {
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3, rr = hs(dx, dz, 1);
        foundation(dx, dz, BL.cobble);
        W(dx, h, dz, rr < 0.3 ? BL.gravel : rr < 0.6 ? BL.mossy_cobble : BL.stone_bricks);
        if (edge) { const wh = (hs(dx, dz, 2) * 4.5) | 0; for (let y = 1; y <= wh; y++) W(dx, h + y, dz, hs(dx, dz, y + 3) < 0.45 ? BL.mossy_cobble : hs(dx, dz, y + 9) < 0.5 ? BL.cobble : BL.stone_bricks); }
        else for (let y = 1; y <= 4; y++) A(dx, h + y, dz);
      }
      if (v < 0.75) chest(1, h + 1, -1, 'ruins');
    } else if (type === 'lighthouse') {
      // classic red & white banded tower on a stone plinth, railed gallery, glowing lantern room, red cap
      clearAbove(4, 22);
      const H = 14, WH = BL.concrete_white ?? BL.wool, RD = BL.concrete_red ?? BL.bricks;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const q = Math.hypot(dx, dz);
        if (q <= 3.3) { foundation(dx, dz, BL.stone_bricks); W(dx, h, dz, BL.stone_bricks); }
        if (q <= 3.3 && q > 2.6) W(dx, h + 1, dz, BL.stone_brick_slab ?? BL.stone_bricks);   // plinth step
        if (q <= 2.6 && q > 1.5) for (let y = 1; y <= H; y++) W(dx, h + y, dz, y <= 2 ? BL.stone_bricks : (((y - 3) / 3) | 0) % 2 ? WH : RD);
        if (q <= 3.3) W(dx, h + H + 1, dz, BL.stone_bricks);                                   // gallery deck
        if (q <= 3.3 && q > 2.6) W(dx, h + H + 2, dz, BL.cobble_wall ?? BL.oak_fence);        // railing
        if (q <= 1.6) {
          const c = dx === 0 && dz === 0;
          W(dx, h + H + 2, dz, c ? BL.glowstone : BL.glass); W(dx, h + H + 3, dz, c ? BL.glowstone : BL.glass);
          W(dx, h + H + 4, dz, RD);
        }
      }
      W(0, h + H + 5, 0, RD);
      A(0, h + 1, -2); A(0, h + 2, -2); A(0, h + 1, -3); W(0, h + 3, 0, BL.torch); chest(1, h + 1, 1, 'lighthouse');
    } else if (type === 'pyramid') {
      clearAbove(6, 10);
      for (let k = 0; k <= 6; k++) {                                       // stepped sandstone pyramid with a banded course
        const q = 6 - k;
        for (let dz = -q; dz <= q; dz++) for (let dx = -q; dx <= q; dx++) {
          if (k === 0) foundation(dx, dz, BL.sandstone);
          W(dx, h + k, dz, (k === 3 && (Math.abs(dx) === q || Math.abs(dz) === q) && ((dx + dz) & 1)) ? BL.stone_bricks : BL.sandstone);
        }
      }
      for (let y = h + 1; y <= h + 3; y++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) A(dx, y, dz);   // hidden chamber
      for (let dz = -6; dz <= -3; dz++) { A(0, h + 1, dz); A(0, h + 2, dz); }                                              // entrance tunnel
      W(0, h, 0, BL.glowstone); W(0, h - 1, 0, BL.tnt);                                                                     // ...and a trap
      W(-2, h + 1, -2, BL.torch); W(2, h + 1, -2, BL.torch);
      chest(-2, h + 1, 2, 'pyramid'); chest(2, h + 1, 2, 'pyramid');
    }
  }
  return top;
}
// loot tables: [key, min, max, weight]
const LOOT = {
  cabin: [['apple', 1, 4, 3], ['cooked_porkchop', 1, 3, 2], ['coal', 2, 8, 3], ['torch', 2, 8, 2], ['string', 1, 4, 1], ['iron_ingot', 1, 3, 1], ['stone_pickaxe', 1, 1, 0.5]],
  ruins: [['bone', 1, 5, 3], ['rotten_flesh', 1, 4, 2], ['iron_ingot', 1, 4, 2], ['gold_ingot', 1, 3, 1], ['coal', 2, 6, 2], ['mossy_cobble', 2, 8, 1], ['diamond', 1, 1, 0.3]],
  lighthouse: [['coal', 3, 10, 3], ['glowstone', 1, 3, 1], ['steak', 1, 3, 2], ['arrow', 2, 8, 1], ['iron_ingot', 1, 3, 1]],
  pyramid: [['gold_ingot', 2, 6, 3], ['iron_ingot', 1, 5, 2], ['diamond', 1, 3, 1], ['bone', 2, 6, 2], ['gunpowder', 1, 5, 2], ['rotten_flesh', 1, 5, 2], ['iron_sword', 1, 1, 0.4]],
};
function lootFor(kind, x, y, z) {
  const tab = LOOT[kind] || LOOT.cabin, rr = mulberry((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ SEED) >>> 0);
  const slots = new Array(27).fill(null), tot = tab.reduce((a, e) => a + e[3], 0), n = 3 + ((rr() * 5) | 0);
  for (let k = 0; k < n; k++) {
    let p = rr() * tot, e = tab[0]; for (const t of tab) { p -= t[3]; if (p <= 0) { e = t; break; } }
    const id = itemId(e[0]); if (id == null) continue;
    const def = itemDef(id), s = { id, count: def.dur ? 1 : e[1] + ((rr() * (e[2] - e[1] + 1)) | 0) };
    if (def.dur) s.dur = def.dur;
    let i = (rr() * 27) | 0; while (slots[i]) i = (i + 1) % 27;
    slots[i] = s;
  }
  return slots;
}
function computeHM(c, x, z) {
  let y = CH - 1;
  for (; y > 0; y--) { const id = c.d[(y * CS + z) * CS + x]; if (id && (B[id].occ || B[id].roof || B[id].liquid === 2)) break; }
  c.hm[z * CS + x] = y;
}
function computeLights(c) {
  c.lights = [];
  const d = c.d;
  for (let y = 0; y <= c.maxY; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const id = d[(y * CS + z) * CS + x];
    if (!id || !B[id].light) continue;
    if (B[id].liquid === 2 && (y + 1 >= CH || d[((y + 1) * CS + z) * CS + x] !== 0)) continue; // only surface lava glows
    if (B[id].liquid === 2 && currentDim === 1 && (x % 3 !== 1 || z % 3 !== 1)) continue;         // nether lava seas: a sparse grid of lights is plenty
    c.lights.push([c.cx * CS + x + 0.5, y + 0.5, c.cz * CS + z + 0.5, B[id].light, id]);
  }
  lightsRev++;   // invalidate the monochrome blocked-light lookup cache in mesher.js
}

let lastK = -1, lastC = null;
function getBlock(x, y, z) {
  if (y < 0) return currentDim === 2 ? 0 : BL.bedrock; if (y >= CH) return 0;   // the End has a void below
  const k = ck(x >> 4, z >> 4);
  let c;
  if (k === lastK) c = lastC; else { c = chunks.get(k); if (c) { lastK = k; lastC = c; } }
  if (!c) return 0;
  return c.d[(y * CS + (z & 15)) * CS + (x & 15)];
}
function skyAt(x, y, z) {
  if (y >= CH) return 1;
  const c = chunks.get(ck(x >> 4, z >> 4)); if (!c) return 1;
  return y > c.hm[(z & 15) * CS + (x & 15)] ? 1 : 0;
}
// Set a block. quiet=true skips mesh/volume updates (used for batch edits).
function setBlock(x, y, z, id, quiet) {
  if (y < 0 || y >= CH) return null;
  const c = chunks.get(ck(x >> 4, z >> 4)); if (!c) return null;
  const lx = x & 15, lz = z & 15, i = (y * CS + lz) * CS + lx, old = c.d[i];
  if (old === id) return null;
  c.d[i] = id; occRev++;
  if (y + 1 > c.maxY) c.maxY = Math.min(CH - 1, y + 1);
  const key = c.cx + ',' + c.cz;
  (curEdits()[key] ||= {})[i] = id;
  computeHM(c, lx, lz);
  if ((old && B[old].light) || (id && B[id].light) || (old && B[old].liquid === 2) || y > 0) {
    if ((old && B[old].light) || (id && B[id].light) || getBlock(x, y - 1, z) === BL.lava) computeLights(c);
  }
  saveWorld();
  if (typeof wsimBlockChanged === 'function') wsimBlockChanged(x, y, z);
  if (!quiet) onBlockChange(x, y, z, old, id, c);
  return c;
}
const isSolid = id => id !== 0 && B[id].solid;
// Collision: full cubes (solid) and the collision boxes of 'box' shapes (slabs, stairs, fences, doors...). Shape boxes can
// reach 0.5 above their cell (fences/walls are 1.5 tall), so the scan starts one cell below the feet.
const COLL_SHAPE = new Uint8Array(B.length);
for (const d of B) if (d && d.shape === 'box') COLL_SHAPE[d.id] = 1;
// calls fn(x0,y0,z0,x1,y1,z1) for every world-space collision box overlapping the entity AABB; fn returning true stops the scan
function forEachCollider(px, py, pz, hw, h, fn) {
  const ax0 = px - hw, ax1 = px + hw, ay0 = py, ay1 = py + h, az0 = pz - hw, az1 = pz + hw;
  for (let x = Math.floor(ax0); x <= Math.floor(ax1); x++)
    for (let y = Math.floor(ay0) - 1; y <= Math.floor(ay1); y++)
      for (let z = Math.floor(az0); z <= Math.floor(az1); z++) {
        const id = getBlock(x, y, z); if (!id) continue;
        if (B[id].solid) { if (y >= Math.floor(ay0) && fn(x, y, z, x + 1, y + 1, z + 1)) return true; continue; }
        if (!COLL_SHAPE[id]) continue;
        const bs = shapeAt(x, y, z, id, true);
        for (let i = 0; i < bs.length; i++) {
          const b = bs[i], bx0 = x + b[0], by0 = y + b[1], bz0 = z + b[2], bx1 = x + b[3], by1 = y + b[4], bz1 = z + b[5];
          if (bx1 > ax0 && bx0 < ax1 && by1 > ay0 && by0 < ay1 && bz1 > az0 && bz0 < az1 && fn(bx0, by0, bz0, bx1, by1, bz1)) return true;
        }
      }
  return false;
}
function boxHits(px, py, pz, hw, h, test = isSolid) {
  if (test === isSolid) return forEachCollider(px, py, pz, hw, h, ALWAYS);
  for (let x = Math.floor(px - hw); x <= Math.floor(px + hw); x++)
    for (let y = Math.floor(py); y <= Math.floor(py + h); y++)
      for (let z = Math.floor(pz - hw); z <= Math.floor(pz + hw); z++)
        if (test(getBlock(x, y, z), x, y, z)) return true;
  return false;
}
// move an entity box along one axis, resolving collisions against the nearest box face. returns true if it hit something.
// The sweep uses one module-level callback and accumulators: players and every mob call this several times a frame, and a
// fresh closure per call was pure garbage-collector work.
const ALWAYS = () => true;
let _mvLim = 0, _mvAmt = 0, _mvK = 0;
function _mvCb(x0, y0, z0, x1, y1, z1) {
  const lo = _mvK === 0 ? x0 : _mvK === 1 ? y0 : z0, hi = _mvK === 0 ? x1 : _mvK === 1 ? y1 : z1;
  if (_mvAmt > 0) { if (lo < _mvLim) _mvLim = lo; } else if (hi > _mvLim) _mvLim = hi;
  return false;
}
function moveBox(p, hw, h, ax, amt) {
  if (!amt) return false;
  const old = p[ax];
  p[ax] += amt;
  _mvAmt = amt; _mvK = ax === 'x' ? 0 : ax === 'y' ? 1 : 2; _mvLim = amt > 0 ? Infinity : -Infinity;
  forEachCollider(p.x, p.y, p.z, hw, h, _mvCb);
  const lim = _mvLim;
  if (lim === Infinity || lim === -Infinity) return false;
  if (ax === 'y') p.y = amt < 0 ? lim : lim - h - 0.001;
  else p[ax] = amt > 0 ? lim - hw - 0.001 : lim + hw + 0.001;
  if (boxHits(p.x, p.y, p.z, hw, h)) p[ax] = old;
  return true;
}
