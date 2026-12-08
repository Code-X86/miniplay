'use strict';
// ================= DIMENSIONS: Overworld (0), The Nether (1), The End (2) =================
// State lives in world.js (currentDim, curEdits(), contKey(), dimItemStash). Save format (all optional, old saves load as overworld):
//   world.dim            dimension the player (world.player) and untagged world.items are in
//   world.edits          overworld block edits (unchanged)      world.dims[1|2].edits   nether / end block edits
//   world.containers     every dimension, keys "x,y,z" / "n:x,y,z" / "e:x,y,z"
//   world.items[i].d     1|2 for dropped items lying in another dimension than world.dim
//   world.dimPos[d]      last position in each dimension {x, y, z, yaw, pitch} (for /dimension)
// Travel: nether portals (obsidian frame >= 4x5, lit with flint and steel or a torch) scale x/z by 8; end portals
// (ring of 12 end portal frames around a 3x3 hole) lead to the obsidian platform at 100, 49, 0; the End's exit fountain leads home.
const DIM_NAMES = ['overworld', 'nether', 'end'], DIM_TITLES = ['the Overworld', 'the Nether', 'the End'];
const NETHER_LAVA = 31;
const C3 = (r, g, b) => new THREE.Color(r, g, b);
// per-dimension lighting: day = fixed dayLight, amb = raster ambient floor (sRGB), minLight = entity floor,
// shAmb = shaders-mode ambient (linear), fog colour / far / near fraction
const DIM_ENV = {
  1: { day: 0.3, skyTop: C3(0.22, 0.045, 0.03), skyHor: C3(0.32, 0.075, 0.045), fog: C3(0.26, 0.055, 0.035), fogFar: 84, fogNear: 0.06,
    amb: C3(0.52, 0.37, 0.33), minLight: 0.28, shAmb: C3(0.25, 0.2, 0.18) },
  2: { day: 0.86, skyTop: C3(0.045, 0.025, 0.07), skyHor: C3(0.13, 0.085, 0.17), fog: C3(0.10, 0.07, 0.13), fogFar: 400, fogNear: 0.45,
    amb: C3(0.56, 0.52, 0.62), minLight: 0.34, shAmb: C3(0.24, 0.22, 0.29) },
};

// ================= NETHER GENERATION =================
const NB = { wastes: 0, crimson: 1, warped: 2, soul: 3, deltas: 4 }, NB_NAMES = ['nether_wastes', 'crimson_forest', 'warped_forest', 'soul_sand_valley', 'basalt_deltas'];
function netherBiome(x, z) {
  const S = SEED + 3000;
  const t = noise2(x / 170, z / 170, S + 1) * 0.7 + noise2(x / 60, z / 60, S + 2) * 0.3;
  const u = noise2(x / 150, z / 150, S + 3) * 0.7 + noise2(x / 55, z / 55, S + 4) * 0.3;
  if (t > 0.6) return NB.crimson; if (t < 0.4) return NB.warped;
  if (u > 0.6) return NB.soul; if (u < 0.4) return NB.deltas;
  return NB.wastes;
}
function genNether(cx, cz) {
  const S = SEED + 7000, bx = cx * CS, bz = cz * CS, P = 4, W = CS + 2 * P;
  const d = new Uint16Array(CS * CS * CH), I = (x, y, z) => (y * CS + z) * CS + x;
  // 3D density on a 4-block lattice over the padded area: open caverns between a thick floor and ceiling
  const G = W / 4 + 1, GY = CH / 4 + 1, den = new Float32Array(G * G * GY);
  for (let gy = 0; gy < GY; gy++) for (let gz = 0; gz < G; gz++) for (let gx = 0; gx < G; gx++) {
    const wx = bx - P + gx * 4, wy = gy * 4, wz = bz - P + gz * 4;
    const n = noise3(wx / 44, wy / 22, wz / 44, S + 1) * 0.6 + noise3(wx / 16, wy / 10, wz / 16, S + 2) * 0.3 + noise3(wx / 7, wy / 6, wz / 7, S + 3) * 0.1;
    const lo = wy < 40 ? (40 - wy) / 40 : 0, hi = wy > 86 ? (wy - 86) / 34 : 0;
    den[(gy * G + gz) * G + gx] = n + lo * lo * 0.9 + hi * hi * 1.3;
  }
  const sol = new Uint8Array(W * W * CH), SI = (px, y, pz) => (y * W + pz) * W + px;
  for (let y = 0; y < CH; y++) {
    const gy = Math.min(GY - 2, y >> 2), ty = (y & 3) / 4;
    for (let pz = 0; pz < W; pz++) {
      const gz = Math.min(G - 2, pz >> 2), tz = (pz & 3) / 4;
      for (let px = 0; px < W; px++) {
        const gx = Math.min(G - 2, px >> 2), tx = (px & 3) / 4;
        const g = (i, j, k) => den[((gy + j) * G + gz + k) * G + gx + i];
        const a = g(0, 0, 0) + (g(1, 0, 0) - g(0, 0, 0)) * tx, b = g(0, 0, 1) + (g(1, 0, 1) - g(0, 0, 1)) * tx;
        const c = g(0, 1, 0) + (g(1, 1, 0) - g(0, 1, 0)) * tx, e = g(0, 1, 1) + (g(1, 1, 1) - g(0, 1, 1)) * tx;
        const ab = a + (b - a) * tz, ce = c + (e - c) * tz;
        sol[SI(px, y, pz)] = ab + (ce - ab) * ty > 0.5 ? 1 : 0;
      }
    }
  }
  const SOL = (px, y, pz) => y < 0 || y >= CH ? 1 : sol[SI(px, y, pz)];
  const bio = new Uint8Array(W * W);
  for (let pz = 0; pz < W; pz++) for (let px = 0; px < W; px++) bio[pz * W + px] = netherBiome(bx + px - P, bz + pz - P);
  // ---- blocks
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const px = x + P, pz = z + P, wx = bx + x, wz = bz + z, b = bio[pz * W + px];
    for (let y = 0; y < CH; y++) {
      let id;
      if (y === 0 || y === CH - 1 || (y < 5 && hash3(wx, y, wz, S + 9) < (5 - y) / 5) || (y > CH - 6 && hash3(wx, y, wz, S + 10) < (y - (CH - 6)) / 5)) id = BL.bedrock;
      else if (SOL(px, y, pz)) {
        const top = !SOL(px, y + 1, pz), top3 = top || !SOL(px, y + 2, pz) || !SOL(px, y + 3, pz), under = !SOL(px, y - 1, pz);
        id = BL.netherrack;
        if (b === NB.crimson) { if (top && y > NETHER_LAVA) id = BL.crimson_nylium; }
        else if (b === NB.warped) { if (top && y > NETHER_LAVA) id = BL.warped_nylium; }
        else if (b === NB.soul) { if (top3) id = noise2(wx / 7, wz / 7, S + 11) > 0.5 ? BL.soul_sand : BL.soul_soil; }
        else if (b === NB.deltas) {
          if (top3 || under) id = noise3(wx / 5, y / 5, wz / 5, S + 12) > 0.47 ? BL.basalt : BL.blackstone;
          if (top && y > NETHER_LAVA + 1 && hash3(wx, y, wz, S + 13) < 0.05) id = BL.lava;          // glowing puddles
          else if (top && hash3(wx, y, wz, S + 14) < 0.07) id = BL.magma_block;
        } else {
          if (top && y >= NETHER_LAVA - 3 && y <= NETHER_LAVA + 3 && hash3(wx, y, wz, S + 15) < 0.35) id = BL.magma_block;   // lava-sea shores
          else if (top3 && noise2(wx / 10, wz / 10, S + 16) > 0.74) id = BL.soul_sand;
          else if (noise3(wx / 9, y / 7, wz / 9, S + 17) > 0.8 && y < 50) id = BL.gravel;
        }
      } else id = y <= NETHER_LAVA ? BL.lava : 0;
      d[I(x, y, z)] = id;
    }
  }
  // ---- ores
  const rr = mulberry((Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ (SEED + 71)) >>> 0);
  const vein = (id, n, size, y0, y1) => {
    for (let v = 0; v < n; v++) {
      let x = rr() * 16, y = y0 + rr() * (y1 - y0), z = rr() * 16;
      for (let s = 0; s < size; s++) {
        const xi = x | 0, yi = y | 0, zi = z | 0;
        if (xi >= 0 && xi < 16 && zi >= 0 && zi < 16 && yi > 0 && yi < CH && d[I(xi, yi, zi)] === BL.netherrack) d[I(xi, yi, zi)] = id;
        x += rr() * 2 - 1; y += rr() * 2 - 1; z += rr() * 2 - 1;
      }
    }
  };
  vein(BL.nether_quartz_ore, 14, 7, 10, 117); vein(BL.nether_gold_ore, 8, 6, 10, 117);
  if (rr() < 0.4) vein(BL.ancient_debris, 1, 2, 8, 22);
  // ---- features (origins in the padded area so they cross chunk borders seamlessly)
  let maxY = CH - 1;
  const set = (x, y, z, id, force) => {
    if (x < 0 || x >= CS || z < 0 || z >= CS || y < 1 || y >= CH - 1) return;
    const i = I(x, y, z), cur = d[i];
    if (cur === 0 || (cur !== BL.bedrock && ((B[cur] && B[cur].replace) || (force && !B[cur].solid)))) d[i] = id;
  };
  const hugeFungus = (x, y, z, wx, wz, crimson) => {
    let h = 5 + ((hash2(wx, wz, S + 30) * 6) | 0);
    let room = 0; while (room < h + 4 && !SOL(x + P, y + room, z + P)) room++;
    h = Math.min(h, room - 3); if (h < 4) return;
    const stem = crimson ? BL.crimson_stem : BL.warped_stem, wart = crimson ? BL.nether_wart_block : BL.warped_wart_block, cy = y + h;
    for (let k = 0; k < h; k++) set(x, y + k, z, stem, true);
    for (let dy = -3; dy <= 0; dy++) {
      const R = dy === 0 ? 1.7 : dy === -3 ? 3.2 : 2.9, Ri = Math.ceil(R);
      for (let dz = -Ri; dz <= Ri; dz++) for (let dx = -Ri; dx <= Ri; dx++) {
        const q = Math.hypot(dx, dz); if (q > R) continue;
        const hh = hash3(wx + dx, cy + dy, wz + dz, S + 31);
        const shell = dy === 0 || q > R - 1.25;
        if (!shell) { if (dy === -1 && hh < 0.12) set(x + dx, cy + dy, z + dz, BL.shroomlight); continue; }
        if (dy === -3 && hh < 0.35) continue;                                 // ragged lower rim
        set(x + dx, cy + dy, z + dz, hh < 0.05 ? BL.shroomlight : wart, true);
        if (crimson && dy === -3 && hh > 0.8) {                               // weeping vines dangle from the rim
          const n = 1 + ((hh * 37) | 0) % 4; for (let k = 1; k <= n; k++) set(x + dx, cy + dy - k, z + dz, BL.weeping_vines);
        }
      }
    }
  };
  const glowCluster = (x, y, z, wx, wz) => {
    const r2 = mulberry((Math.imul(wx, 91815541) ^ Math.imul(y, 68491) ^ Math.imul(wz, 21635791) ^ SEED) >>> 0);
    let px = x, py = y, pz = z; const n = 8 + ((r2() * 14) | 0);
    for (let k = 0; k < n; k++) {
      set(px, py, pz, BL.glowstone);
      if (r2() < 0.5) set(px + (r2() < 0.5 ? 1 : -1), py, pz, BL.glowstone);
      if (r2() < 0.5) set(px, py, pz + (r2() < 0.5 ? 1 : -1), BL.glowstone);
      const m = r2(); if (m < 0.45) py--; else if (m < 0.6) px++; else if (m < 0.75) px--; else if (m < 0.9) pz++; else pz--;
      if (py < y - 6) py = y - 6;
    }
  };
  for (let pz = 1; pz < W - 1; pz++) for (let px = 1; px < W - 1; px++) {
    const x = px - P, z = pz - P, wx = bx + x, wz = bz + z, b = bio[pz * W + px], inside = x >= 0 && x < CS && z >= 0 && z < CS;
    for (let y = NETHER_LAVA + 1; y < CH - 7; y++) {
      const s0 = SOL(px, y, pz);
      if (!s0 && SOL(px, y - 1, pz) && !SOL(px, y + 1, pz)) {                  // floor cell (standing space)
        const r = hash3(wx, y, wz, S + 20);
        if ((b === NB.crimson || b === NB.warped) && r < 0.028) hugeFungus(x, y, z, wx, wz, b === NB.crimson);
        else if (b === NB.soul && r < 0.004) { for (let k = 0; k < 40 && !SOL(px, y + k, pz); k++) set(x, y + k, z, BL.basalt, true); }
        else if (b === NB.deltas && r < 0.03) { const n = 1 + ((r * 1000) | 0) % 4; for (let k = 0; k < n; k++) set(x, y + k, z, BL.basalt, true); }
        else if (inside && (b === NB.crimson || b === NB.warped) && y > NETHER_LAVA + 1) {
          const own = b === NB.crimson, r2 = hash3(wx, y, wz, S + 21);
          if (r2 < 0.14) set(x, y, z, own ? BL.crimson_roots : BL.warped_roots);
          else if (r2 < 0.19) set(x, y, z, own ? BL.crimson_fungus : BL.warped_fungus);
          else if (r2 < 0.2) set(x, y, z, own ? BL.warped_fungus : BL.crimson_fungus);
        }
      } else if (!s0 && SOL(px, y + 1, pz) && y + 1 < CH - 6) {               // ceiling cell
        const r = hash3(wx, y, wz, S + 22);
        if (r < 0.0065) glowCluster(x, y, z, wx, wz);
        else if (inside && b === NB.crimson && r < 0.025) { const n = 1 + ((r * 997) | 0) % 6; for (let k = 0; k < n && !SOL(px, y - k, pz); k++) set(x, y - k, z, BL.weeping_vines); }
      }
    }
  }
  // ---- nether-brick bridges (fortress-lite): long east-west spans with railings, lanterns and pillars down to the lava
  for (let k = Math.floor((bz - 8) / 128); k <= Math.floor((bz + 24) / 128); k++) {
    if (hash2(k, 1, S + 51) > 0.6) continue;
    const zc = k * 128 + 64 + ((hash2(k, 0, S + 50) * 32) | 0) - 16, H = 58 + ((hash2(k, 2, S + 52) * 16) | 0);
    for (let z = 0; z < CS; z++) {
      const dz = bz + z - zc; if (Math.abs(dz) > 2) continue;
      for (let x = 0; x < CS; x++) {
        const wx = bx + x; if (hash2(Math.floor(wx / 96), k, S + 53) > 0.55) continue;
        for (let y = H + 1; y <= H + 5; y++) d[I(x, y, z)] = 0;
        d[I(x, H, z)] = BL.nether_bricks;
        if (Math.abs(dz) === 2) { d[I(x, H + 1, z)] = BL.nether_bricks; if (((wx % 8) + 8) % 8 === 0) d[I(x, H + 2, z)] = BL.lantern; }
        if (((wx % 16) + 16) % 16 === 0 && Math.abs(dz) <= 1) for (let y = H - 1; y > 1 && (d[I(x, y, z)] === 0 || d[I(x, y, z)] === BL.lava || B[d[I(x, y, z)]].replace); y--) d[I(x, y, z)] = BL.nether_bricks;
      }
    }
  }
  return { d, maxY, chests: [] };
}

// ================= END GENERATION =================
function endCol(x, z) {             // [bottom, top] of the end-stone column at x, z (or null over the void)
  const S = SEED + 9000, r = Math.hypot(x, z);
  if (r < 140) {
    const R = 78 + (noise2(x / 28, z / 28, S + 1) - 0.5) * 34;
    if (r >= R) return null;
    const f = r / R, top = 55 + Math.round((noise2(x / 20, z / 20, S + 2) - 0.5) * 5 + (1 - f) * 6);
    return [top - Math.round(3 + (1 - f * f) * 34 * (0.75 + noise2(x / 14, z / 14, S + 3) * 0.5)), top];
  }
  if (r > 220) {
    const n = noise2(x / 64, z / 64, S + 4) * 0.75 + noise2(x / 22, z / 22, S + 5) * 0.25;
    if (n > 0.62) { const k = (n - 0.62) / 0.38; const top = 50 + Math.round(noise2(x / 90, z / 90, S + 6) * 20 + k * 6); return [top - Math.round(2 + k * 40), top]; }
  }
  return null;
}
let endPillarSeed = null, endPillars = [];
function getEndPillars() {
  if (endPillarSeed === SEED) return endPillars;
  endPillarSeed = SEED; endPillars = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + (hash2(i, 0, SEED + 9100) - 0.5) * 0.2;
    endPillars.push({ x: Math.round(Math.cos(a) * 43), z: Math.round(Math.sin(a) * 43), r: 2 + ((i * 7) % 4) * 0.8, top: 76 + ((i * 37) % 10) * 3, cage: i % 3 === 0 });
  }
  return endPillars;
}
const END_SPAWN = [100.5, 49, 0.5];
function genEnd(cx, cz) {
  const S = SEED + 9000, bx = cx * CS, bz = cz * CS;
  const d = new Uint16Array(CS * CS * CH), I = (x, y, z) => (y * CS + z) * CS + x;
  const chests = [], put = (x, y, z, id) => { if (y > 0 && y < CH) d[I(x, y, z)] = id; };
  const pillars = getEndPillars(), h0 = endCol(0, 0)[1];
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = bx + x, wz = bz + z, col = endCol(wx, wz);
    if (col) for (let y = Math.max(1, col[0]); y <= col[1]; y++) put(x, y, z, BL.end_stone);
    // obsidian pillars crowned with glowing crystals (some caged)
    for (const p of pillars) {
      const q = Math.hypot(wx - p.x, wz - p.z);
      if (q <= p.r) for (let y = 30; y <= p.top; y++) put(x, y, z, BL.obsidian);
      if (p.cage && Math.abs(wx - p.x) <= 1 && Math.abs(wz - p.z) <= 1 && (wx !== p.x || wz !== p.z)) for (let y = p.top + 1; y <= p.top + 3; y++) put(x, y, z, BL.glass_pane);
      if (wx === p.x && wz === p.z) { put(x, p.top + 1, z, BL.bedrock); put(x, p.top + 2, z, BL.sea_lantern); }
    }
    // exit fountain at the world centre: bedrock bowl filled with end portal, central pillar topped with an end rod
    const rc = Math.hypot(wx, wz);
    if (rc <= 4.6) {
      for (let y = h0 + 1; y <= h0 + 6; y++) put(x, y, z, 0);
      if (rc <= 3.6) put(x, h0, z, BL.bedrock);
      if (wx === 0 && wz === 0) { for (let y = h0 + 1; y <= h0 + 4; y++) put(x, y, z, BL.bedrock); put(x, h0 + 5, z, BL.end_rod); }
      else if (rc <= 2.6) put(x, h0 + 1, z, BL.end_portal);
      else if (rc <= 3.6) put(x, h0 + 1, z, BL.bedrock);
    }
    // arrival platform
    if (Math.abs(wx - 100) <= 2 && Math.abs(wz) <= 2) { put(x, 48, z, BL.obsidian); for (let y = 49; y <= 51; y++) put(x, y, z, 0); }
    // chorus plants
    if (col && rc > 12) {
      const r = hash2(wx, wz, S + 40), far = rc > 200;
      if (r < (far ? 0.012 : 0.0015) && d[I(x, col[1] + 1, z)] === 0) {
        const n = 2 + ((hash2(wx, wz, S + 41) * 5) | 0);
        for (let k = 1; k < n; k++) put(x, col[1] + k, z, BL.chorus_plant);
        put(x, col[1] + n, z, BL.chorus_flower);
      }
    }
  }
  // purpur towers on the outer islands (origins from a coarse grid, footprint clipped to this chunk)
  for (let gz = Math.floor((bz - 8) / 80); gz <= Math.floor((bz + 24) / 80); gz++) for (let gx = Math.floor((bx - 8) / 80); gx <= Math.floor((bx + 24) / 80); gx++) {
    if (hash2(gx, gz, S + 20) > 0.3) continue;
    const ox = gx * 80 + 20 + ((hash2(gx, gz, S + 21) * 40) | 0), oz = gz * 80 + 20 + ((hash2(gx, gz, S + 22) * 40) | 0);
    if (Math.hypot(ox, oz) < 240) continue;
    const c0 = endCol(ox, oz); if (!c0) continue;
    const base = c0[1], H = 14 + ((hash2(gx, gz, S + 23) * 10) | 0), top = base + H;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const x = ox + dx - bx, z = oz + dz - bz; if (x < 0 || x >= CS || z < 0 || z >= CS) continue;
      const ax = Math.abs(dx), az = Math.abs(dz);
      if (ax <= 4 && az <= 4 && (ax === 4 || az === 4)) { put(x, top, z, BL.purpur_block); if (ax === 4 && az === 4) put(x, top + 1, z, BL.end_rod); continue; }
      for (let y = base - 3; y <= base; y++) put(x, y, z, BL.end_stone_bricks);
      for (let y = base + 1; y < top; y++) {
        const wall = ax === 3 || az === 3, corner = ax === 3 && az === 3, lvl = (y - base) % 6;
        if (wall) put(x, y, z, corner ? BL.purpur_pillar : lvl === 3 && (dx === 0 || dz === 0) ? BL.glass : BL.purpur_block);
        else put(x, y, z, lvl === 0 ? BL.purpur_block : 0);
      }
      put(x, top, z, BL.purpur_block);
      if (dx === 0 && dz === -3) { put(x, base + 1, z, 0); put(x, base + 2, z, 0); }
      if (dx === 0 && dz === 0) for (let y = base + 1; y < top; y += 6) put(x, y + 1, z, BL.end_rod);
      if (dx === 2 && dz === 2) { put(x, base + 1, z, BL.chest); chests.push([x, base + 1, z, 'end']); }
    }
  }
  return { d, maxY: CH - 1, chests };
}
if (typeof LOOT === 'object') LOOT.end = [['diamond', 1, 3, 2], ['iron_ingot', 2, 6, 3], ['gold_ingot', 2, 6, 3], ['ender_eye', 1, 3, 2], ['chorus_fruit', 2, 6, 3],
  ['end_rod', 2, 6, 2], ['diamond_sword', 1, 1, 0.5], ['diamond_pickaxe', 1, 1, 0.4], ['obsidian', 2, 5, 1]];

function genDimChunk(cx, cz) { return currentDim === 1 ? genNether(cx, cz) : genEnd(cx, cz); }
function dimHeightAt(x, z) {
  if (currentDim === 1) return CH - 1;
  const c = endCol(x, z); return c ? c[1] : 0;
}
function dimBiomeAt(x, y, z) {
  if (currentDim === 1) return NB_NAMES[netherBiome(x, z)];
  return Math.hypot(x, z) < 140 ? 'the_end' : endCol(x, z) ? 'end_highlands' : 'small_end_islands';
}

// ================= SWITCHING =================
let dimBusy = false;
function ensureArea(x, z, r) {
  for (let cz = Math.floor((z - r) / CS) - 1; cz <= Math.floor((z + r) / CS) + 1; cz++)
    for (let cx = Math.floor((x - r) / CS) - 1; cx <= Math.floor((x + r) / CS) + 1; cx++) if (!chunks.has(ck(cx, cz))) genChunk(cx, cz);
}
// Move the player to dimension `to`; place() runs once the target dimension is active and returns [x, y, z] (chunks may be generated in it).
function switchDimension(to, place, msg) {
  if (dimBusy || !world || to === currentDim && !place) return false;
  dimBusy = true;
  try {
    const from = currentDim;
    (world.dimPos ||= {})[from] = { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch };
    for (const e of droppedItems) if (!e.nid) dimItemStash.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, s: e.stack, ...(from ? { d: from } : {}) });
    if (from === 0) { if (typeof mirrorWeather === 'function') mirrorWeather(); }
    if (typeof closeScreen === 'function' && typeof screen !== 'undefined' && screen) closeScreen(true);
    mine = null;
    clearWorldObjects();
    currentDim = to; world.dim = to;
    const keep = [];
    for (const it of dimItemStash) { if ((it.d | 0) === to) dropItem(it.s, it.x, it.y, it.z); else keep.push(it); }
    dimItemStash = keep;
    if (to === 0) { if (typeof restoreWeather === 'function') restoreWeather(world.weather); }
    else dimWeatherOff();
    const pos = place();
    player.pos.set(pos[0], pos[1], pos[2]); player.vel.set(0, 0, 0); player.fallStart = null;
    if (pos[3] !== undefined) player.yaw = pos[3];
    fogLim = 0;
    updateChunks(60, 30);
    portalT = 0; portalCool = true;
    if (typeof hudDirty !== 'undefined') hudDirty = true;
    chat(msg || '§5You entered ' + DIM_TITLES[to]);
    saveWorld(true);
    return true;
  } finally { dimBusy = false; }
}
function dimOnStart() { portalT = 0; portalCool = true; if (currentDim) dimWeatherOff(); }
function dimWeatherOff() {
  if (typeof WEATHER === 'undefined') return;
  Object.assign(WEATHER, { rain: 0, snow: 0, thunder: 0, flash: 0, dust: 0, blizzard: 0, mist: 0, fogBoost: 0, wet: 0, snowCover: 0, puddle: 0 });
  for (const o of [typeof rainObj !== 'undefined' && rainObj, typeof snowObj !== 'undefined' && snowObj, typeof dustObj !== 'undefined' && dustObj,
    typeof ripObj !== 'undefined' && ripObj, typeof splObj !== 'undefined' && splObj]) if (o) o.visible = false;
  if (typeof bolts !== 'undefined') { for (const b of bolts) scene.remove(b.obj); bolts.length = 0; }
  if (typeof updateRainAudio === 'function') updateRainAudio();
}

// ================= PORTALS =================
const isNetherPortal = id => id === BL.nether_portal || id === BL.nether_portal_z;
// flood the air region at x,y,z inside a plane (axis 0: x-y plane, 1: z-y plane); valid if it is a filled rectangle
// 2..21 wide and 3..21 tall bounded by obsidian on every side
function portalRegion(x, y, z, axis) {
  const cells = [], seen = new Set(), q = [[x, y, z]], key = (a, b, c) => a + ',' + b + ',' + c;
  const free = id => id === 0 || (B[id] && B[id].replace) || isNetherPortal(id);
  if (!free(getBlock(x, y, z))) return null;
  seen.add(key(x, y, z));
  let x0 = x, x1 = x, y0 = y, y1 = y;
  while (q.length) {
    const [a, b, c] = q.pop(); cells.push([a, b, c]);
    if (cells.length > 441) return null;
    const u = axis ? c : a; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const na = axis ? a : a + du, nb = b + dv, nc = axis ? c + du : c, k = key(na, nb, nc);
      if (seen.has(k)) continue;
      const id = getBlock(na, nb, nc);
      if (id === BL.obsidian) continue;
      if (!free(id) || nb < 1 || nb >= CH - 1) return null;
      seen.add(k); q.push([na, nb, nc]);
    }
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w < 2 || h < 3 || w > 21 || h > 21 || cells.length !== w * h) return null;
  return cells;
}
function tryIgnitePortal(x, y, z) {
  for (const axis of [0, 1]) {
    const cells = portalRegion(x, y, z, axis); if (!cells) continue;
    const id = axis ? BL.nether_portal_z : BL.nether_portal;
    for (const [a, b, c] of cells) setBlock(a, b, c, id, true);
    remeshAround(cells);
    return true;
  }
  return false;
}
function remeshAround(cells) {
  const seen = new Set();
  for (const [a, , c] of cells) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const k = ck((a >> 4) + dx, (c >> 4) + dz); if (seen.has(k)) continue; seen.add(k);
    const ch = chunks.get(k); if (ch) { if (!dx && !dz) buildMesh(ch); else ch.dirty = true; }   // dirty also survives an in-flight first mesh
  }
}
// connected blocks matching pred from a start cell (6-neighbour), capped
function floodBlocks(x, y, z, pred, cap = 600) {
  const out = [], seen = new Set([x + ',' + y + ',' + z]), q = [[x, y, z]];
  while (q.length && out.length < cap) {
    const [a, b, c] = q.pop(); if (!pred(getBlock(a, b, c))) continue; out.push([a, b, c]);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const k = (a + dx) + ',' + (b + dy) + ',' + (c + dz); if (!seen.has(k)) { seen.add(k); q.push([a + dx, b + dy, c + dz]); }
    }
  }
  return out;
}
let dimCollapsing = false;
function collapse(x, y, z, pred) {
  if (dimCollapsing) return; dimCollapsing = true;
  try {
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (!pred(getBlock(x + dx, y + dy, z + dz))) continue;
      const cells = floodBlocks(x + dx, y + dy, z + dz, pred);
      for (const [a, b, c] of cells) setBlock(a, b, c, 0, true);
      remeshAround(cells);
      if (cells.length && typeof snd === 'function') sndc('place_hard', 500, 0.3, 0.4);
    }
  } finally { dimCollapsing = false; }
}
// ring of 12 frames (5x5 square without corners) around an empty 3x3 -> fill with end portal
const END_RING = []; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if ((Math.abs(dx) === 2) !== (Math.abs(dz) === 2)) END_RING.push([dx, dz]);
function tryEndPortal(x, y, z) {
  for (const [ox, oz] of END_RING) {
    const cx = x - ox, cz = z - oz;
    if (!END_RING.every(([dx, dz]) => getBlock(cx + dx, y, cz + dz) === BL.end_portal_frame)) continue;
    const cells = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const id = getBlock(cx + dx, y, cz + dz); if (id && !B[id].replace && id !== BL.end_portal) { cells.length = 0; break; } cells.push([cx + dx, y, cz + dz]); }
    if (cells.length !== 9) continue;
    for (const [a, b, c] of cells) setBlock(a, b, c, BL.end_portal, true);
    remeshAround(cells);
    chat('§5The End portal opens...'); if (typeof snd === 'function') sndc('end_portal', 150, 1.2, 0.8);
    return true;
  }
  return false;
}
function dimOnBlockChange(x, y, z, old, id) {
  if ((old === BL.obsidian || isNetherPortal(old)) && !isNetherPortal(id)) collapse(x, y, z, isNetherPortal);
  if (old === BL.end_portal_frame && id !== BL.end_portal_frame) collapse(x, y, z, v => v === BL.end_portal);
  if (id === BL.end_portal_frame) tryEndPortal(x, y, z);
}
// right-click with flint and steel (or a torch into a frame) lights a nether portal
const _dimUseItem = useItem;
useItem = function () {
  const s = held();
  if (s && (s.id === ITN.flint_and_steel || s.id === BL.torch) && playing && !player.dead) {
    const h = raycast();
    if (h) {
      const hb = B[h.id], x = hb && hb.replace ? h.x : h.x + h.face[0], y = hb && hb.replace ? h.y : h.y + h.face[1], z = hb && hb.replace ? h.z : h.z + h.face[2];
      if (tryIgnitePortal(x, y, z)) {
        swingT = 1; if (typeof snd === 'function') sndc('place_metal', 900, 0.25, 0.5);
        if (s.id === ITN.flint_and_steel) damageHeld();
        chat('§5The portal flickers to life');
        return;
      }
      if (s.id === ITN.flint_and_steel) { swingT = 1; if (typeof snd === 'function') sndc('flint', 2500, 0.08, 0.3); return; }
    }
  }
  return _dimUseItem.apply(this, arguments);
};

// ---- nether portal travel: find a portal near the scaled position, or build one
function findPortal(x, z, r) {
  let best = null, bd = 1e9;
  for (let cz = Math.floor((z - r) / CS); cz <= Math.floor((z + r) / CS); cz++) for (let cx = Math.floor((x - r) / CS); cx <= Math.floor((x + r) / CS); cx++) {
    const c = chunks.get(ck(cx, cz)); if (!c) continue;
    const d = c.d;
    for (let i = 0; i < d.length; i++) {
      const id = d[i]; if (id !== BL.nether_portal && id !== BL.nether_portal_z) continue;
      const lx = i & 15, lz = (i >> 4) & 15, y = i >> 8, wx = cx * CS + lx, wz = cz * CS + lz;
      if (isNetherPortal(c.d[i - 256])) continue;                                   // want the bottom row
      const dd = (wx - x) ** 2 + (wz - z) ** 2; if (dd < bd && dd <= r * r) { bd = dd; best = [wx, y, wz, id]; }
    }
  }
  return best;
}
function buildPortal(tx, tz) {
  // standing space: solid floor, 4 air cells tall, prefer mid heights; otherwise carve one out at a fixed height
  let y = -1;
  const ok = (yy) => { const f = getBlock(tx, yy - 1, tz), f2 = getBlock(tx + 1, yy - 1, tz); if (!f || !B[f].solid || !f2 || !B[f2].solid) return false;
    for (let dy = 0; dy < 4; dy++) for (let dx = -1; dx <= 2; dx++) { const b = getBlock(tx + dx, yy + dy, tz); if (b && !B[b].replace) return false; } return true; };
  if (currentDim === 1) { for (let yy = 40; yy < 100 && y < 0; yy++) if (ok(yy)) y = yy; if (y < 0) y = 64; }
  else if (currentDim === 0) { y = Math.max(SEA + 1, heightAt(tx, tz) + 1); for (let yy = y; yy < Math.min(CH - 8, y + 8); yy++) if (ok(yy)) { y = yy; break; } }
  else y = 60;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 2; dx++) for (let dy = 0; dy <= 3; dy++) {
    const b = getBlock(tx + dx, y + dy, tz + dz); if (b !== BL.bedrock) setBlock(tx + dx, y + dy, tz + dz, 0, true);
  }
  for (let dz = -1; dz <= 1; dz++) for (let dx = 0; dx <= 1; dx++) if (dz) { const f = getBlock(tx + dx, y - 1, tz + dz); if (!f || !B[f].solid) setBlock(tx + dx, y - 1, tz + dz, BL.obsidian, true); }
  for (let dx = -1; dx <= 2; dx++) { setBlock(tx + dx, y - 1, tz, BL.obsidian, true); setBlock(tx + dx, y + 3, tz, BL.obsidian, true); }
  for (let dy = 0; dy < 3; dy++) { setBlock(tx - 1, y + dy, tz, BL.obsidian, true); setBlock(tx + 2, y + dy, tz, BL.obsidian, true); }
  const cells = []; for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx <= 1; dx++) { setBlock(tx + dx, y + dy, tz, BL.nether_portal, true); cells.push([tx + dx, y + dy, tz]); }
  return [tx, y, tz, BL.nether_portal];
}
function travelNether() {
  const to = currentDim === 1 ? 0 : 1, p = player.pos, k = to === 1 ? 1 / 8 : 8;
  const tx = Math.floor(p.x * k), tz = Math.floor(p.z * k), r = to === 1 ? 16 : 32;
  return switchDimension(to, () => {
    ensureArea(tx, tz, r);
    const f = findPortal(tx, tz, r) || buildPortal(tx, tz);
    const [x, y, z, id] = f;
    // stand in the portal, facing out of it
    return id === BL.nether_portal_z ? [x + 0.5, y, z + 0.5, Math.PI / 2] : [x + 0.5, y, z + 0.5, 0];
  });
}
function travelEnd() {
  if (currentDim === 2) {
    const sp = player.spawn || [0.5, 80, 0.5];
    return switchDimension(0, () => { ensureArea(sp[0], sp[2], 8); return [sp[0], sp[1], sp[2]]; });
  }
  return switchDimension(2, () => {
    ensureArea(END_SPAWN[0], END_SPAWN[2], 8);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {                // like MC: the platform is rebuilt on every arrival
      setBlock(100 + dx, 48, dz, BL.obsidian, true); for (let y = 49; y <= 51; y++) setBlock(100 + dx, y, dz, 0, true);
    }
    return [END_SPAWN[0], END_SPAWN[1], END_SPAWN[2], Math.PI / 2];
  });
}

// ================= PER-FRAME =================
let portalT = 0, portalCool = true, magmaT = 0;
const portalOv = document.createElement('div');
portalOv.id = 'portalov';
portalOv.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:3;mix-blend-mode:screen;' +
  'filter:blur(10px);background:radial-gradient(circle at center, rgba(150,60,255,.12) 0%, rgba(140,40,230,.5) 45%, rgba(80,0,170,.92) 75%),' +
  'repeating-conic-gradient(from 0deg, rgba(200,110,255,.3) 0deg 12deg, rgba(60,0,130,.15) 12deg 24deg)';
document.body.appendChild(portalOv);
function portalContact() {
  const p = player.pos;
  for (let x = Math.floor(p.x - PW); x <= Math.floor(p.x + PW); x++) for (let y = Math.floor(p.y); y <= Math.floor(p.y + PH - 0.01); y++)
    for (let z = Math.floor(p.z - PW); z <= Math.floor(p.z + PW); z++) {
      const id = getBlock(x, y, z);
      if (isNetherPortal(id)) return 1;
      if (id === BL.end_portal && p.y < y + 0.8) return 2;
    }
  return 0;
}
function dimTick(dt) {
  if (!playing || !world || player.dead) { portalOv.style.opacity = 0; return; }
  const k = portalContact();
  if (!k) { portalCool = false; portalT = Math.max(0, portalT - dt * 2); }
  else if (!portalCool) {
    if (k === 2) travelEnd();
    else { portalT += dt; if (portalT >= (world.mode === 'creative' ? 1 : 3)) { portalT = 0; travelNether(); } }
  }
  const warp = k === 1 && !portalCool ? portalT / 3 : portalT / 3 * 0.5;
  portalOv.style.opacity = Math.min(0.95, warp).toFixed(3);
  if (warp > 0.01) portalOv.style.transform = `scale(${1.6 + warp * 0.2}) rotate(${(performance.now() / 40) % 360}deg)`;
  // magma blocks burn feet (sneaking is safe, like MC)
  magmaT -= dt;
  if (magmaT <= 0 && player.onGround && !player.sneak) {
    const b = getBlock(Math.floor(player.pos.x), Math.floor(player.pos.y - 0.05), Math.floor(player.pos.z));
    if (b === BL.magma_block) { hurtPlayer(1, undefined, undefined, 'lava'); magmaT = 0.5; }
  }
}
// ---- sky dome for the Nether (swirling haze) and the End (dark violet starfield)
const dimSkyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  uniforms: { uDim: { value: 1 }, uTime: { value: 0 }, uFog: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
uniform float uDim; uniform float uTime; uniform vec3 uFog; uniform vec3 uTop; uniform vec3 uHor; varying vec3 vDir;
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  vec3 d = normalize(vDir);
  vec3 col;
  if (uDim < 1.5) {
    float n = vn(d * 3.0 + vec3(uTime * 0.02, -uTime * 0.013, 0.0)) * 0.6 + vn(d * 7.0 - vec3(0.0, uTime * 0.03, uTime * 0.02)) * 0.4;
    col = uFog * (0.82 + 0.35 * n);
    col += vec3(0.10, 0.02, 0.0) * smoothstep(0.0, -0.8, d.y);        // lava glow from below
  } else {
    col = mix(uHor, uTop, pow(max(d.y, 0.0), 0.6));
    col = mix(col, uHor * 0.6, smoothstep(0.0, -0.6, d.y));
    float neb = vn(d * 2.5 + 7.0) * 0.65 + vn(d * 6.0) * 0.35;
    col += vec3(0.10, 0.04, 0.14) * smoothstep(0.55, 0.85, neb);
    vec3 g = floor(d * 180.0); float s = h3(g);
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 60.0);
    col += vec3(0.85, 0.8, 1.0) * step(0.9965, s) * tw * smoothstep(-0.2, 0.2, d.y);
  }
  gl_FragColor = vec4(col, 1.0);
}` });
dimSkyMat.depthTest = true;   // drawn after the terrain, so only pixels that can show sky run the haze/star shader
const dimSky = new THREE.Mesh(new THREE.SphereGeometry(470, 32, 16), dimSkyMat);
dimSky.renderOrder = 900; dimSky.frustumCulled = false; dimSky.layers.set(3); dimSky.visible = false; scene.add(dimSky);
function dimSkyFrame(cam, now) {
  const E = currentDim ? DIM_ENV[currentDim] : null;
  dimSky.visible = !!E; if (!E) return;
  dimSky.position.copy(cam);
  const u = dimSkyMat.uniforms; u.uDim.value = currentDim; u.uTime.value = now / 1000; u.uFog.value.copy(E.fog); u.uTop.value.copy(E.skyTop); u.uHor.value.copy(E.skyHor);
}

// ================= COMMANDS / RESPAWN =================
function dimArrival(to) {
  const last = world.dimPos && world.dimPos[to];
  if (last && Number.isFinite(last.x)) return () => { ensureArea(last.x, last.z, 4); return [last.x, last.y, last.z, last.yaw]; };
  if (to === 2) return () => { ensureArea(END_SPAWN[0], END_SPAWN[2], 8); for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) setBlock(100 + dx, 48, dz, BL.obsidian, true); return END_SPAWN.slice(); };
  if (to === 0) { const sp = player.spawn; return () => { ensureArea(sp[0], sp[2], 4); return sp.slice(); }; }
  const p = player.pos, tx = Math.floor(currentDim === 0 ? p.x / 8 : p.x), tz = Math.floor(currentDim === 0 ? p.z / 8 : p.z);
  return () => { ensureArea(tx, tz, 16); const f = findPortal(tx, tz, 16) || buildPortal(tx, tz); return [f[0] + 0.5, f[1], f[2] + 0.5]; };
}
if (typeof COMMANDS === 'object') {
  COMMANDS.dimension = a => {
    const w = (a[0] || '').toLowerCase().replace(/^minecraft:/, '').replace(/^the_/, '');
    const to = { overworld: 0, world: 0, o: 0, '0': 0, nether: 1, n: 1, '1': 1, '-1': 1, end: 2, e: 2, '2': 2 }[w];
    if (to === undefined) return chat('§cUsage: /dimension overworld|nether|end   (you are in ' + DIM_TITLES[currentDim] + ')');
    if (to === currentDim) return chat('§7You are already in ' + DIM_TITLES[to]);
    switchDimension(to, dimArrival(to));
  };
  COMMANDS.dim = COMMANDS.dimension;
  COMMANDS.nether = () => COMMANDS.dimension(['nether']);
  COMMANDS.end = () => COMMANDS.dimension(['end']);
  COMMANDS.overworld = () => COMMANDS.dimension(['overworld']);
  const _spawnCmd = COMMANDS.spawn;
  COMMANDS.spawn = a => { if (currentDim) { const sp = player.spawn; switchDimension(0, () => { ensureArea(sp[0], sp[2], 4); return sp.slice(); }, '§7Teleported to spawn'); } else _spawnCmd(a); };
  const _help = COMMANDS.help;
  COMMANDS.help = a => { _help(a); chat('§e/dimension <overworld|nether|end>  (portals: obsidian frame + flint and steel; 12 end portal frames around a 3x3 hole)'); };
}
// dying in another dimension respawns you at your overworld spawn point
const _dimRespawnState = respawnState;
respawnState = function () {
  if (currentDim && world) { const sp = player.spawn; switchDimension(0, () => { ensureArea(sp[0], sp[2], 4); return sp.slice(); }, '§7You wake up in the Overworld'); }
  return _dimRespawnState.apply(this, arguments);
};
