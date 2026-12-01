'use strict';
// ================= HOST: the game data the engine is allowed to read =================
// The engine (engine/*.js) reads game state only through this object (engine name: HOST). Loaded right after the block
// tables (data.js), the world (world.js) and the settings (settings.js), before engine/meshcore.js builds its lookup tables.
// Values that exist now and are never reassigned are bound directly; everything defined by a later script or reassigned
// while playing is a getter (read on use). Getters for scripts that may be absent (net.js, ui.js) return undefined.
ENGINE.bind({
  // ---- block / item tables (game/data.js) ----
  B,              // block definitions by id: { key, n, shape, solid, occ, liquid, light, leaves, tex, boxes, ... }
  BL,             // block id by key (BL.stone, BL.lava, ...)
  ITN,            // item id by key (ITN.stick, ...)
  COVER,          // Uint8Array[id * 6 + face]: face fully covered by the block's shape (culling)
  WATER_COL, WATER_LVL, WATER_PAL,   // per-id water colour index / flow level (-1 = not water) and the water colour palette
  isBlockId, isWater, itemDef, shapeBoxes,   // (id) -> bool; (id) -> bool; (id) -> item/block def; (id, get(dx, dy, dz) -> neighbour id, coll) -> boxes
  // ---- world (game/world.js) ----
  CS, CH, SEA,    // chunk size (x/z), world height, sea level
  chunks, ck,     // Map of loaded chunk records by ck(cx, cz) key: { cx, cz, d: Uint16Array ids, hm, sky, meshed, dirty, lod, ... }
  getBlock, skyAt, surface, heightAt, isSolid,   // (x, y, z) -> id; (x, y, z) -> sky light 0..1; (x, z) -> { b: biome, ... }; (x, z) -> terrain height; (id) -> bool
  get currentDim() { return currentDim; },       // 0 overworld, 1 nether, 2 end
  // ---- settings (game/settings.js) ----
  S,              // the live settings object (renderer, shader preset, effects, render distance, ...); the engine never replaces it
  SHADER_Q, SHADER_Q_KEYS, saveSettings,         // shader presets, the keys they set, persist S (auto quality steps presets)
  toast(msg, icon) { if (typeof UIX !== 'undefined') UIX.toast(msg, icon); },   // short on-screen notice (auto quality)
  // ---- frame / session state (game/main.js, game/weather.js, game/water.js) ----
  get time() { return time; },                   // day cycle 0..1
  get dayLight() { return dayLight; },           // 0.12..1 sky light factor for this frame
  get playing() { return playing; }, get paused() { return paused; },
  get OFFS() { return OFFS; },                   // chunk offsets inside the render distance, nearest first
  get WEATHER() { return WEATHER; },             // weather state (rain, snow, cloudCover, wind, flash, wet, puddle, mist, dust, ...)
  get AC() { return AC; },                       // the game's AudioContext (null until the first click); ambient + rain sounds
  get waterFlowVec() { return waterFlowVec; },   // (x, y, z) -> flow direction of a water cell (ripple sim)
  // ---- player / entities (game/player.js, game/inventory.js, game/entities.js) ----
  get player() { return player; },               // { pos, vel, yaw, pitch, onGround, fly, sneak, sprint, dead, hurtFlash, ... }
  get playerName() { return playerName; },
  get handSwingP() { return handSwingP; },       // arm swing progress 0..1 (1 = idle)
  get held() { return held; },                   // () -> the held item stack or null
  get mobs() { return mobs; }, get dyingMobs() { return dyingMobs; }, get droppedItems() { return droppedItems; },
  // ---- multiplayer (game/net.js, optional) ----
  get NET() { return typeof NET !== 'undefined' ? NET : undefined; },
});
