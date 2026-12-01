'use strict';
// ================= FLOWING WATER =================
// Minecraft-style flow on tick-scheduled cells. Levels live in the block id (data.js WATER_LVL): water = source (0),
// water_flow_1..7 spread sideways, water_flow_8 = falling column. Only cells that get scheduled update (block edits next
// to water), so world-gen oceans stay still. LAN: only the world authority simulates; its edits sync like any other.
const WQ = new Map(); let waterT = 0;
const wKey = (x, y, z) => x + ',' + y + ',' + z;
function waterSimOn() { return !(typeof NET !== 'undefined' && NET.connected && world && world.mp && NET.follower); }
function waterSchedule(x, y, z) { if (y >= 0 && y < CH && WQ.size < 20000) WQ.set(wKey(x, y, z), [x, y, z]); }
// any change touching water wakes it and its neighbours
function waterNotify(x, y, z, old, id) {
  if (!waterSimOn()) return;
  let near = isWater(id) || isWater(old);
  if (!near) for (const [dx, dy, dz] of WN6) if (isWater(getBlock(x + dx, y + dy, z + dz))) { near = true; break; }
  if (!near) return;
  mixWake(x, y, z); for (const [dx, dy, dz] of WN6) mixWake(x + dx, y + dy, z + dz);
  waterSchedule(x, y, z); for (const [dx, dy, dz] of WN6) waterSchedule(x + dx, y + dy, z + dz);
}
const WN6 = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]], WH4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const wLoaded = (x, z) => chunks.has(ck(x >> 4, z >> 4));
// water can flow into air, non-solid plants / torches (washed away) and other flowing water
const washable = id => !id || (!B[id].liquid && (B[id].shape === 'cross' || B[id].shape === 'torch' || !!B[id].replace));
const wFlowInto = (x, y, z) => { if (y < 0 || !wLoaded(x, z)) return false; const id = getBlock(x, y, z); return washable(id) || WATER_LVL[id] > 0; };
// spreading sideways needs something to rest on (solid, or water)
const wResting = (x, y, z) => { if (y <= 0) return true; const b = getBlock(x, y - 1, z); return !(washable(b) || WATER_LVL[b] > 0); };
const wTouched = new Set();
function waterSet(x, y, z, id) {
  const old = getBlock(x, y, z); if (old === id) return;
  if (old && !isWater(old) && B[old].drop !== null && typeof dropItem === 'function') {   // washed-away plant / torch drops itself
    const dr = B[old].drop === undefined ? (B[old].item ?? old) : B[old].drop;
    if (typeof dr === 'number') dropItem({ id: dr, count: 1 }, x + 0.5, y + 0.3, z + 0.5);
  }
  const c = setBlock(x, y, z, id, true); if (!c) return;
  wTouched.add(c);
  const lx = x & 15, lz = z & 15;
  if (lx === 0 || lx === 15 || lz === 0 || lz === 15) for (const [dx, dz] of WH4) { const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (n) n.dirty = true; }
  if (isWater(id)) for (const [dx, dy, dz] of WN6) if (getBlock(x + dx, y + dy, z + dz) === BL.lava) setBlock(x + dx, y + dy, z + dz, BL.obsidian);
  if (!id) popUnsupported(x, y, z);
  waterSchedule(x, y, z); for (const [dx, dy, dz] of WN6) waterSchedule(x + dx, y + dy, z + dz);
  if (isWater(id)) mixWake(x, y, z);
}
// the level a non-source cell should have, from what feeds it (-1 = dry)
function waterWant(x, y, z) {
  if (isWater(getBlock(x, y + 1, z))) return 8;
  let best = 99, src = 0;
  for (const [dx, dz] of WH4) {
    const l = WATER_LVL[getBlock(x + dx, y, z + dz)]; if (l < 0) continue;
    if (l === 0) src++;
    if (!wResting(x + dx, y, z + dz) && l !== 0) continue;   // a cell that is still falling doesn't spread sideways
    best = Math.min(best, l === 8 ? 1 : l + 1);
  }
  if (src >= 2 && wResting(x, y, z)) return 0;             // infinite water: two sources feed a resting cell
  return best <= 7 ? best : -1;
}
// directions toward the nearest drop within 4 blocks (Minecraft-style), or all open directions when there is none
function waterDirs(x, y, z) {
  let bestD = 99, out = [];
  for (let i = 0; i < 4; i++) {
    const [dx, dz] = WH4[i]; let nx = x + dx, nz = z + dz;
    if (!wFlowInto(nx, y, nz) || WATER_LVL[getBlock(nx, y, nz)] === 0) continue;
    let d = 99;
    for (let s = 1; s <= 4; s++) {
      if (s > 1) { nx += dx; nz += dz; if (!wFlowInto(nx, y, nz)) break; }
      if (wFlowInto(nx, y - 1, nz)) { d = s; break; }
      // also look one step sideways off the straight line
      let side = false; for (const [ex, ez] of WH4) if ((ex !== -dx || ez !== -dz) && (ex || ez) && !(ex === dx && ez === dz) && wFlowInto(nx + ex, y, nz + ez) && wFlowInto(nx + ex, y - 1, nz + ez)) side = true;
      if (side) { d = s + 1; break; }
    }
    if (d < bestD) { bestD = d; out = [i]; } else if (d === bestD) out.push(i);
  }
  return out;
}
function waterUpdate(x, y, z) {
  if (!wLoaded(x, z)) return;
  let id = getBlock(x, y, z), l = WATER_LVL[id];
  if (l > 0) {                                            // flowing: re-derive level from what feeds it, dry up when nothing does
    const w = waterWant(x, y, z);
    if (w < 0) { waterSet(x, y, z, 0); return; }
    if (w !== l) { waterSet(x, y, z, waterOfLevel(w, WATER_COL[id])); if (w > l && w !== 8) return; id = getBlock(x, y, z); l = w; }
  }
  if (l < 0) return;
  // fall first
  if (y > 0 && wFlowInto(x, y - 1, z)) { if (WATER_LVL[getBlock(x, y - 1, z)] !== 8) waterSet(x, y - 1, z, waterOfLevel(8, WATER_COL[id])); if (l !== 0) return; }   // sources also spread sideways (like MC)
  const next = l === 0 || l === 8 ? 1 : l + 1;
  if (next > 7) return;
  for (const i of waterDirs(x, y, z)) {
    const nx = x + WH4[i][0], nz = z + WH4[i][1], n = getBlock(x + WH4[i][0], y, z + WH4[i][1]), nl = WATER_LVL[n];
    if (nl < 0 ? washable(n) : (nl > next && nl !== 8)) waterSet(nx, y, nz, waterOfLevel(next, WATER_COL[id]));
  }
}
// flowing water's push direction at a cell: toward lower-level neighbours (and down-slope off edges)
function waterFlowVec(x, y, z) {
  const l = WATER_LVL[getBlock(x, y, z)]; if (l < 0) return [0, 0];
  const lv = l === 8 ? 0 : l; let fx = 0, fz = 0;
  for (const [dx, dz] of WH4) {
    const nl = WATER_LVL[getBlock(x + dx, y, z + dz)];
    if (nl >= 0 && nl !== 8) { const d = nl - lv; fx += dx * d; fz += dz * d; }
    else if (nl < 0 && wFlowInto(x + dx, y, z + dz) && l > 0) { fx += dx * 2; fz += dz * 2; }
  }
  if (l === 0 && fx === 0 && fz === 0) return [0, 0];
  const n = Math.hypot(fx, fz); return n ? [fx / n * 0.15, fz / n * 0.15] : [0, 0];
}
// ---- water colour mixing: cells on a colour boundary drift to the palette colour nearest their weighted neighbourhood
// average (dyes weigh more than plain water, mud a bit more), so a splash of clean water vanishes into a muddy lake and
// dye diffuses a short way out. Authority only; changes are ordinary block edits (sync + save like flow).
// underwater view colour: trilinear blend of the water cells around the eye, eased over time -> [r, g, b, murk, colourStrength]
const eyeMixW = [0.2, 0.42, 0.8, 0, 0], eyeMixT = [0, 0, 0, 0, 0];
eyeMixW.n = 0;
function eyeWaterMix(dt) {
  const p = camera.position, fx = p.x - 0.5, fy = p.y - 0.5, fz = p.z - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const T = eyeMixT; T.fill(0); let W = 0;
  for (let j = 0; j < 8; j++) {
    const dx = j & 1, dy = j >> 2, dz = j >> 1 & 1, c = WATER_COL[getBlock(x0 + dx, y0 + dy, z0 + dz)]; if (c < 0) continue;
    const w = (dx ? fx - x0 : 1 - fx + x0) * (dy ? fy - y0 : 1 - fy + y0) * (dz ? fz - z0 : 1 - fz + z0) + 1e-4, P = WATER_PAL[c];
    T[0] += P[2][0] * w; T[1] += P[2][1] * w; T[2] += P[2][2] * w; T[3] += P[3] * w; T[4] += (c ? 1 : 0) * w; W += w;
  }
  if (!W) return eyeMixW;
  const a = eyeMixW.n ? 1 - Math.exp(-dt * 2.5) : 1; eyeMixW.n = 1;
  for (let i = 0; i < 5; i++) eyeMixW[i] += (T[i] / W - eyeMixW[i]) * a;
  return eyeMixW;
}
const MQ = new Map(), MIX_W = new Float32Array(WATER_PAL.length); let mixT = 0;
const WN26 = []; for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dy || dz) WN26.push([dx, dy, dz]);
// each cell waits MIX_DELAY seconds after being woken: fronts advance one cell layer at a time, gently and coherently
let mixClk = 0; const MIX_DELAY = 1.2;
function mixSchedule(x, y, z) { const k = wKey(x, y, z); if (y >= 0 && y < CH && MQ.size < 8000 && !MQ.has(k)) MQ.set(k, [x, y, z, mixClk + MIX_DELAY]); }
function mixWake(x, y, z) {
  if (!waterSimOn()) return;
  const c = WATER_COL[getBlock(x, y, z)]; if (c < 0) return;
  for (const [dx, dy, dz] of WN26) { const n = WATER_COL[getBlock(x + dx, y + dy, z + dz)]; if (n >= 0 && n !== c) { mixSchedule(x, y, z); return; } }
}
const wPalD = (c, r, g, b, m) => { const P = WATER_PAL[c], q = P[2]; return (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2 + 0.5 * (P[3] - m) ** 2; };
function mixUpdate(x, y, z) {
  if (!wLoaded(x, z)) return false;
  const id = getBlock(x, y, z), c = WATER_COL[id]; if (c < 0) return false;
  const cw = MIX_W; cw.fill(0); cw[c] = WATER_PAL[c][4] * 2;
  const P = WATER_PAL[c]; let W = P[4] * 2, r = P[2][0] * W, g = P[2][1] * W, b = P[2][2] * W, m = P[3] * W, diff = false, allow = 31 | 1 << c;
  for (const [dx, dy, dz] of WN26) {   // whole 3x3x3 neighbourhood: small patches lose to the body around them, straight fronts hold
    const nc = WATER_COL[getBlock(x + dx, y + dy, z + dz)]; if (nc < 0) continue;
    if (nc !== c) { diff = true; allow |= 1 << nc; }   // only colours actually present (or natural ones) can result: clean + mud never turns blue dye
    const Q = WATER_PAL[nc], q = Q[4]; W += q; cw[nc] += q; r += Q[2][0] * q; g += Q[2][1] * q; b += Q[2][2] * q; m += Q[3] * q;
  }
  if (!diff) return false;
  r /= W; g /= W; b /= W; m /= W;
  let t = -1;
  for (let k = 0; k < cw.length; k++) if (k !== c && cw[k] > 2 * cw[c] && (t < 0 || cw[k] > cw[t])) t = k;   // swamped by one colour: absorbed
  // deterministic (no coin flips -> no scattered checkerboard): absorption is a weighted majority vote, which rounds fronts
  // off and eats lone specks; the front creeps one layer per mix tick. The mesher / shader blend the remaining hard edge.
  if (t < 0) t = waterNearest(r, g, b, m, allow);
  else { waterSet(x, y, z, waterOfLevel(WATER_LVL[id], t)); for (const [dx, dy, dz] of WN26) if (isWater(getBlock(x + dx, y + dy, z + dz))) mixSchedule(x + dx, y + dy, z + dz); return true; }
  if (t === c || wPalD(t, r, g, b, m) > 0.8 * wPalD(c, r, g, b, m)) return false;   // hysteresis: no flicker on a settled boundary
  if (cw[t] > 0 && cw[t] <= cw[c]) return false;   // a colour already here only takes over where it outweighs this one (dye can't flood a lake)
  let same = 0; for (const [dx, dy, dz] of WN6) if (WATER_COL[getBlock(x + dx, y + dy, z + dz)] === c) same++;
  if (same >= 5) return false;   // blend colours only form right on the front (a coherent band), never as specks inside a body
  waterSet(x, y, z, waterOfLevel(WATER_LVL[id], t));
  for (const [dx, dy, dz] of WN26) if (isWater(getBlock(x + dx, y + dy, z + dz))) mixSchedule(x + dx, y + dy, z + dz);
  return true;
}
// dye used on water: flood-fill tint (radius 3, 48 cells max) of the water body around the clicked cell
function dyeWater(x0, y0, z0, c) {
  const seen = new Set([wKey(x0, y0, z0)]), q = [[x0, y0, z0]]; let n = 0;
  while (q.length && n < 48) {
    const [x, y, z] = q.shift(), id = getBlock(x, y, z); if (!isWater(id)) continue;
    if (WATER_COL[id] !== c) { const ch = setBlock(x, y, z, waterOfLevel(WATER_LVL[id], c), true); if (ch) { wTouched.add(ch); n++; } }
    for (const [dx, dy, dz] of WN6) {
      const nx = x + dx, ny = y + dy, nz = z + dz, k = wKey(nx, ny, nz);
      if (seen.has(k) || (nx - x0) ** 2 + (ny - y0) ** 2 + (nz - z0) ** 2 > 9) continue;
      seen.add(k); if (isWater(getBlock(nx, ny, nz))) q.push([nx, ny, nz]);
    }
  }
  for (const k of seen) { const [x, y, z] = k.split(',').map(Number); mixWake(x, y, z); }
  wFlushMeshes();
  return n > 0;
}
function wFlushMeshes() {
  for (const c of wTouched) {
    c.dirty = true;   // deferred to the streaming queue so the water tick never meshes synchronously
    for (const [dx, dz] of WH4) { const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (n) n.dirty = true; }
  }
  wTouched.clear();
}
function mixTick(dt) {
  if ((mixT += dt) < 0.3 || !MQ.size) return; mixClk += mixT; mixT = 0;
  if (!waterSimOn()) { MQ.clear(); return; }
  const lim = world && world.mp ? 3 : 40;   // LAN: stay well inside the server's block-edit rate limit
  const batch = []; for (const [k, v] of MQ) { if (v[3] > mixClk) continue; batch.push(v); MQ.delete(k); if (batch.length >= 300) break; }
  let n = 0;
  for (let i = 0; i < batch.length; i++) {
    if (n >= lim) { for (let j = i; j < batch.length; j++) { const v = batch[j]; MQ.set(wKey(v[0], v[1], v[2]), v); } break; }
    if (mixUpdate(batch[i][0], batch[i][1], batch[i][2])) n++;
  }
  if (n) wFlushMeshes();
}
function waterTick(dt) {
  mixTick(dt);
  if ((waterT += dt) < 0.25) return; waterT = 0;
  if (!gameRule('waterFlow')) return;   // /gamerule waterFlow false: water stays put (queue kept for later)
  if (!WQ.size || !waterSimOn()) { if (!waterSimOn()) WQ.clear(); return; }
  const batch = []; for (const [k, v] of WQ) { batch.push(v); WQ.delete(k); if (batch.length >= 600) break; }
  for (const [x, y, z] of batch) waterUpdate(x, y, z);
  for (const c of wTouched) c.dirty = true;   // rebuilt by the streaming queue next frame
  wTouched.clear();
}
