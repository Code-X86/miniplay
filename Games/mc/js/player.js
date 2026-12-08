'use strict';
const PW = 0.3, PH = 1.8, EYE = 1.62;
const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: false, fly: false, sneak: false, sprint: false,
  health: 20, hunger: 20, saturation: 5, exhaustion: 0, air: 15, fallStart: null, hurtCD: 0, hurtFlash: 0, regenT: 0, starveT: 0, drownT: 0, lavaT: 0, dead: false, spawn: [0, 70, 0],
  xp: 0, xpLevel: 0 };
let playerName = 'Player';
let swingT = 0, mine = null, actionCD = 0, attackCD = 0, stepDist = 0, viewMode = 0; // 0 first, 1 back, 2 front
let bowActive = false, bowDraw = 0;
const hurtEl = document.getElementById('hurt');

function playerSaveData() {
  return { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch, fly: player.fly, health: player.health, hunger: player.hunger,
    sat: player.saturation, inv: inv.slots, armor: inv.armor, xp: player.xp, xpLevel: player.xpLevel, sel, spawn: player.spawn, name: playerName };
}
function findSpawn() {
  for (let i = 0; i < 600; i++) {
    const a = i * 0.5, r = i * 4, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    const s = surface(x, z);
    if (s.h > SEA + 1 && s.b !== 'ocean' && s.b !== 'mountain') return [x + 0.5, s.h + 1.01, z + 0.5];
  }
  return [0.5, heightAt(0, 0) + 1.01, 0.5];
}
function initPlayer() {
  const p = world.player;
  if (p) {
    player.pos.set(p.x, p.y, p.z); player.yaw = p.yaw; player.pitch = p.pitch; player.fly = !!p.fly && world.mode === 'creative';
    player.health = p.health > 0 ? p.health : 20; player.hunger = p.hunger ?? 20; player.saturation = p.sat ?? 5;
    player.xp = Number.isFinite(p.xp) ? p.xp : 0; player.xpLevel = Number.isFinite(p.xpLevel) ? p.xpLevel : 0;
    inv.slots = (p.inv || new Array(36).fill(null)).slice(0, 36).map(validStack); while (inv.slots.length < 36) inv.slots.push(null);
    inv.armor = (p.armor || new Array(4).fill(null)).slice(0, 4).map(validStack); while (inv.armor.length < 4) inv.armor.push(null);
    for (let i = 0; i < 4; i++) { const a = inv.armor[i]; if (a && (!itemDef(a.id).armor || itemDef(a.id).armor.slot !== i)) inv.armor[i] = null; }
    sel = p.sel || 0; player.spawn = p.spawn || findSpawn();
  } else {
    player.spawn = findSpawn(); player.pos.set(...player.spawn);
    inv.slots = new Array(36).fill(null); inv.armor = new Array(4).fill(null); sel = 0;
    player.health = 20; player.hunger = 20; player.saturation = 5; player.xp = 0; player.xpLevel = 0;
    if (world.mode === 'creative') ['grass', 'dirt', 'stone', 'cobble', 'planks', 'log', 'glass', 'torch', 'glowstone'].forEach((k, i) => inv.slots[i] = stack(itemId(k), 64));
  }
  player.vel.set(0, 0, 0); player.dead = false; player.air = 15; player.fallStart = null;
  if (world.mode !== 'creative') player.fly = false;   // a new survival world / guest join must not inherit fly
  // drop unknown item ids from older/foreign saves (they would crash the HUD every frame)
  for (const k in world.containers || {}) { const c = world.containers[k]; if (c && Array.isArray(c.slots)) c.slots = c.slots.map(validStack); }
  if (Array.isArray(world.items)) world.items = world.items.filter(it => it && validStack(it.s));
  hudDirty = true;
}
function validStack(s) { return s && typeof s.id === 'number' && itemDef(s.id) && s.count > 0 ? s : null; }
function respawnState() {
  player.dead = false; player.health = 20; player.hunger = 20; player.saturation = 5; player.air = 15;
  player.pos.set(...player.spawn); player.vel.set(0, 0, 0); player.fallStart = null; hudDirty = true;
}
function setGameMode(m) {
  world.mode = m;
  if (m === 'survival') player.fly = false;
  hudDirty = true; saveWorld();
}
function lookDir() { const d = new THREE.Vector3(); camera.getWorldDirection(d); return d; }

// ================= FOOTSTEPS =================
// Per-material procedural footstep sounds: a few pre-rendered noise/resonance variants per material (built on first use),
// played with a random pitch/volume wobble. footstep() is also used for mobs and other players (distance + stereo pan).
const STEP_VARIANTS = 4, stepBufs = {};
function stepMat(id) {
  const b = id && B[id]; if (!b) return 'stone';
  if (isWater(id)) return 'water';
  const k = b.key;
  if (b.leaves || k === 'vine') return 'leaves';
  if (/snow/.test(k)) return 'snow';
  if (/wool|carpet|moss|hay/.test(k)) return 'wool';
  if (/sand(?!stone)|soul_s/.test(k)) return 'sand';
  if (/gravel/.test(k)) return 'gravel';
  if (/grass|nylium|mycel/.test(k) || b.shape === 'cross') return 'grass';
  if (/dirt|clay|farmland|path|mud/.test(k)) return 'dirt';
  if (/glass|ice|amethyst/.test(k)) return 'glass';
  if (/iron|gold|copper|lantern|anvil|mirror/.test(k)) return 'metal';
  if (b.tool === 'axe' || /plank|log|wood|stem|table|chest|bookshelf|ladder/.test(k)) return 'wood';
  return 'stone';
}
// the block under an entity's feet (the cell below when standing on a full block, the cell itself for slabs), water when wading
function stepGround(x, y, z) {
  const fx = Math.floor(x), fz = Math.floor(z), at = getBlock(fx, Math.floor(y + 0.05), fz);
  if (at && isWater(at)) return at;
  if (at && !B[at].liquid && B[at].shape !== 'cross' && !B[at].solid) return at;
  return getBlock(fx, Math.floor(y - 0.1), fz);
}
function stepBuf(mat, n) {
  const key = mat + n; if (stepBufs[key]) return stepBufs[key];
  const sr = AC.sampleRate, len = Math.floor(sr * (mat === 'metal' ? 0.32 : mat === 'water' ? 0.3 : 0.2)), buf = AC.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const rnd = mulberry(mat.length * 977 + n * 131 + mat.charCodeAt(0));
  const grains = [], g = (cnt, spread, dec, amp) => { for (let i = 0; i < cnt; i++) grains.push([Math.floor(rnd() * spread * sr), dec * (0.6 + rnd() * 0.8), amp * (0.5 + rnd() * 0.5)]); };
  const tone = [];                                    // [freq, decay, amp]
  let lp = 0.5, hp = 0;                               // one-pole low-pass coefficient, high-pass blend
  switch (mat) {
    case 'grass': g(5, 0.07, 0.012, 1); lp = 0.55; hp = 0.25; break;
    case 'leaves': g(9, 0.1, 0.01, 0.8); lp = 0.7; hp = 0.4; break;
    case 'dirt': g(2, 0.03, 0.03, 1); lp = 0.18; tone.push([95, 0.04, 0.5]); break;
    case 'gravel': g(14, 0.09, 0.006, 1); lp = 0.45; hp = 0.08; break;
    case 'sand': g(1, 0.0, 0.07, 0.8); g(6, 0.08, 0.02, 0.4); lp = 0.35; hp = 0.15; break;
    case 'snow': g(12, 0.11, 0.009, 0.9); lp = 0.3; hp = 0.05; break;
    case 'wood': g(1, 0, 0.018, 0.8); lp = 0.3; tone.push([170 + rnd() * 30, 0.06, 0.7], [390 + rnd() * 40, 0.035, 0.35]); break;
    case 'stone': g(1, 0, 0.012, 1); g(2, 0.02, 0.005, 0.5); lp = 0.5; hp = 0.12; tone.push([120, 0.03, 0.4]); break;
    case 'glass': g(1, 0, 0.006, 0.8); lp = 0.9; hp = 0.5; tone.push([2900 + rnd() * 400, 0.05, 0.25], [4300 + rnd() * 300, 0.035, 0.15]); break;
    case 'metal': g(1, 0, 0.008, 0.7); lp = 0.7; hp = 0.2; tone.push([520 + rnd() * 40, 0.16, 0.35], [1330 + rnd() * 60, 0.1, 0.22], [2150, 0.07, 0.12]); break;
    case 'wool': g(1, 0, 0.04, 0.7); lp = 0.06; break;
    case 'water': g(10, 0.16, 0.02, 0.6); lp = 0.4; hp = 0.05; tone.push([300 + rnd() * 200, 0.08, 0.15]); break;
  }
  let l = 0, prev = 0;
  for (let i = 0; i < len; i++) {
    let env = 0;
    for (const [s0, dec, amp] of grains) if (i >= s0) env += amp * Math.exp(-(i - s0) / sr / dec) * Math.min(1, (i - s0) / (sr * 0.0015));
    l += ((rnd() * 2 - 1) * env - l) * lp;
    const h = l - prev; prev = l;
    let v = l * (1 - hp) + h * hp * 2;
    for (const [f, dec, amp] of tone) v += Math.sin(i / sr * f * 6.2832) * amp * Math.exp(-i / sr / dec);
    d[i] = v * Math.min(1, (len - i) / (sr * 0.01));
  }
  return stepBufs[key] = buf;
}
const STEP_GAIN = { grass: 0.9, leaves: 0.8, dirt: 1.1, gravel: 0.9, sand: 0.8, snow: 0.9, wood: 0.9, stone: 0.8, glass: 0.6, metal: 0.45, wool: 0.9, water: 0.7 };
// id: ground block id (or a material name); vol ~1 for a normal walking step; rate: pitch multiplier. Positional (distance + pan).
function footstep(id, x, y, z, vol = 1, rate = 1) {
  if (typeof AC === 'undefined' || !AC || !S.volume || !id) return;
  const mat = typeof id === 'string' ? id : stepMat(id);
  const cp = typeof camera !== 'undefined' ? camera.position : player.pos;
  const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z, dist = Math.hypot(dx, dy, dz);
  if (dist > 24) return;
  const att = 1 / (1 + Math.max(0, dist - 1.8) ** 2 * 0.05);
  const buf = stepBuf(mat, (Math.random() * STEP_VARIANTS) | 0);
  const gain = 0.32 * vol * att * (0.8 + Math.random() * 0.4) * (STEP_GAIN[mat] || 1) * S.volume;
  const r = rate * (0.88 + Math.random() * 0.24);
  if (typeof BCAUDIO !== 'undefined') { BCAUDIO.sample(buf, x, y, z, gain, r); return; }
  const src = AC.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = r;
  const gn = AC.createGain(); gn.gain.value = gain;
  let node = src.connect(gn);
  if (dist > 2 && AC.createStereoPanner) {            // pan relative to where the camera faces
    const yaw = player.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), pn = AC.createStereoPanner();
    pn.pan.value = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / Math.max(1, Math.hypot(dx, dz)))) * 0.8;
    node = node.connect(pn);
  }
  node.connect(AC.destination); src.start();
}

// ================= DAMAGE =================
function armorPoints() { return (inv.armor || []).reduce((n, s) => n + (s ? itemDef(s.id).armor?.points || 0 : 0), 0); }
function xpNeed(level) { return level <= 15 ? 2 * level + 7 : level <= 30 ? 5 * level - 38 : 9 * level - 158; }
function gainXP(n) {
  n = +n; if (!(n > 0) || player.dead) return;
  player.xp += n;
  let up = 0;
  while (player.xp >= xpNeed(player.xpLevel)) { player.xp -= xpNeed(player.xpLevel); player.xpLevel++; up++; if (up > 50) break; }
  hudDirty = true;
  if (up) { chat('§aLevel up! You are now level ' + player.xpLevel); sndc('levelup', 1100, 0.18, 0.35); }
}
function damageArmor() {
  if (world.mode !== 'survival' || !inv.armor) return;
  for (let i = 0; i < 4; i++) {
    const s = inv.armor[i]; if (!s) continue;
    s.dur--; if (s.dur <= 0) { inv.armor[i] = null; sndc('toolbreak', 2800, 0.2, 0.45); chat('§7Your ' + itemDef(s.id).n + ' broke!'); }
  }
  hudDirty = true;
}
function hurtPlayer(n, fromX, fromZ, source) {
  if (world.mode === 'creative' || player.dead || player.hurtCD > 0) return;
  if (source && typeof MOBS === 'object' && Object.values(MOBS).some(d => d.n === source)) { const df = world.difficulty || 'normal'; if (df === 'peaceful') return; n = Math.max(1, Math.round(n * ({ easy: 0.5, hard: 1.5 }[df] || 1))); }
  const pts = armorPoints();
  if (pts && source !== 'starve' && source !== 'drown') { n = Math.max(1, n * (1 - Math.min(0.8, pts * 0.04))); damageArmor(); }
  player.health = Math.max(0, player.health - n);
  player.hurtCD = 0.5; player.hurtFlash = 0.35;
  hurtEl._o = 1; hurtEl.style.opacity = 1;
  camKick(n, fromX, fromZ);
  if (fromX !== undefined) { const dx = player.pos.x - fromX, dz = player.pos.z - fromZ, d = Math.hypot(dx, dz) || 1; player.vel.x += dx / d * 7; player.vel.z += dz / d * 7; player.vel.y = Math.max(player.vel.y, 5); }
  player.exhaustion += 0.1;
  sndc('hurt', 300, 0.2, 0.6); hudDirty = true;

  if (player.health <= 0) die(source ? { Zombie: 'was slain by Zombie', Skeleton: 'was shot by Skeleton', Creeper: 'was blown up by Creeper', fall: 'hit the ground too hard', lava: 'tried to swim in lava', drown: 'drowned', starve: 'starved to death', cactus: 'was pricked to death', tnt: 'blew up', fire: 'went up in flames', Wolf: 'was slain by Wolf' }[source] || (String(source).startsWith('player:') ? 'was slain by ' + String(source).slice(7) : 'died') : 'died');
}
function die(msg) {
  if (player.dead) return;
  player.dead = true; player.health = 0;
  if (typeof chatOpen !== 'undefined' && chatOpen) closeChat();
  chat('§c' + playerName + ' ' + msg);
  closeScreen(true); // first, so crafting-grid / cursor items go back to the inventory and drop with it
  eating = null; mine = null;
  player.back = [player.pos.x, player.pos.y, player.pos.z, currentDim | 0];
  if (world.mode === 'survival' && !gameRule('keepInventory')) {
    for (let i = 0; i < 36; i++) if (inv.slots[i]) { dropItem(inv.slots[i], player.pos.x, player.pos.y + 1, player.pos.z, true); inv.slots[i] = null; }
    for (let i = 0; i < 4; i++) if (inv.armor && inv.armor[i]) { dropItem(inv.armor[i], player.pos.x, player.pos.y + 1, player.pos.z, true); inv.armor[i] = null; }
  }
  document.exitPointerLock();
  showMenu('death'); document.getElementById('deathmsg').textContent = playerName + ' ' + msg;
  hudDirty = true;
}
function respawn() {
  respawnState();
  hideMenus(); lockPointer();
}

// ================= RAYCAST =================
const _rayDir = new THREE.Vector3(), RAY_FACES = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
function raycast(maxD = 5, hitWater = false) {   // called every frame (block outline): no per-step allocations
  const o = camera.position, dir = camera.getWorldDirection(_rayDir);
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
  const dx = Math.abs(1 / dir.x), dy = Math.abs(1 / dir.y), dz = Math.abs(1 / dir.z);
  let tx = sx > 0 ? (x + 1 - o.x) * dx : (o.x - x) * dx, ty = sy > 0 ? (y + 1 - o.y) * dy : (o.y - y) * dy, tz = sz > 0 ? (z + 1 - o.z) * dz : (o.z - z) * dz;
  let fi = -1, t = 0;   // fi: index into RAY_FACES of the face we entered through (-1: started inside)
  const face = () => fi < 0 ? [0, 0, 0] : RAY_FACES[fi].slice();
  while (t <= maxD) {
    const id = getBlock(x, y, z);
    if (id && (!B[id].liquid || (hitWater && isWaterSource(id)))) {
      if (B[id].shape !== 'box') return { x, y, z, id, face: face(), t, hy: o.y + dir.y * t - y };
      const bh = rayBoxes(o, dir, x, y, z, shapeAt(x, y, z, id, false));      // shapes: only their actual boxes are clickable
      if (bh && bh.t <= maxD) return { x, y, z, id, face: bh.face, t: bh.t, hy: o.y + dir.y * bh.t - y };
    }
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += dx; fi = sx > 0 ? 0 : 1; }
    else if (ty < tz) { y += sy; t = ty; ty += dy; fi = sy > 0 ? 2 : 3; }
    else { z += sz; t = tz; tz += dz; fi = sz > 0 ? 4 : 5; }
  }
  return null;
}

// nearest ray hit against a list of block-local boxes in cell (x,y,z): { t, face } or null
function rayBoxes(o, dir, x, y, z, boxes) {
  let best = null;
  for (const b of boxes) {
    let t0 = -Infinity, t1 = Infinity, ax = -1;
    for (let k = 0; k < 3; k++) {
      const oo = k === 0 ? o.x - x : k === 1 ? o.y - y : o.z - z, dd = k === 0 ? dir.x : k === 1 ? dir.y : dir.z;
      if (Math.abs(dd) < 1e-9) { if (oo < b[k] || oo > b[k + 3]) { t0 = Infinity; break; } continue; }
      let a = (b[k] - oo) / dd, c = (b[k + 3] - oo) / dd; if (a > c) { const tmp = a; a = c; c = tmp; }
      if (a > t0) { t0 = a; ax = k; } if (c < t1) t1 = c;
    }
    if (t0 > t1 || t1 < 0 || ax < 0) continue;
    const t = Math.max(t0, 0);
    if (!best || t < best.t) { const face = [0, 0, 0]; face[ax] = (ax === 0 ? dir.x : ax === 1 ? dir.y : dir.z) > 0 ? -1 : 1; best = { t, face }; }
  }
  return best;
}
// world-space bounding box of a block's selection shape (cube = whole cell)
function selectionBox(x, y, z, id) {
  const bs = B[id] && B[id].shape === 'box' ? shapeAt(x, y, z, id, false) : null;
  if (!bs || !bs.length) return [0, 0, 0, 1, 1, 1];
  const r = [1, 1, 1, 0, 0, 0];
  for (const b of bs) for (let k = 0; k < 3; k++) { r[k] = Math.min(r[k], b[k]); r[k + 3] = Math.max(r[k + 3], b[k + 3]); }
  return r;
}

// ================= EXPLOSIONS =================
function explode(cx, cy, cz, power = 3) {
  sndc('explode', 120, 1.2, 1.5, cx + 0.5, cy + 0.5, cz + 0.5);
  { const dd = Math.hypot(player.pos.x - cx - 0.5, player.pos.y + 1 - cy, player.pos.z - cz - 0.5); camShake(Math.max(0, 1.2 - dd / (power * 8)) * power / 3); }
  const touched = new Set(), rad = power + 0.5, removed = [], changed = [];
  for (let x = -power - 1; x <= power + 1; x++) for (let y = -power - 1; y <= power + 1; y++) for (let z = -power - 1; z <= power + 1; z++) {
    const d = Math.sqrt(x * x + y * y + z * z); if (d > rad * (0.75 + hash3(cx + x, cy + y, cz + z, 9) * 0.35)) continue;
    const wx = cx + x, wy = cy + y, wz = cz + z, id = getBlock(wx, wy, wz);
    if (!id || B[id].h < 0 || B[id].h >= 50) continue;
    if (id === BL.tnt) { setBlock(wx, wy, wz, 0, true); changed.push([wx, wy, wz, 0]); const g = worldGen; setTimeout(() => { if (playing && g === worldGen) explode(wx, wy, wz, 3); }, 300 + Math.random() * 400); continue; }
    dropContainer(wx, wy, wz);
    const c = setBlock(wx, wy, wz, 0, true);
    if (c) removed.push(wx, wy, wz);
    if (c) changed.push([wx, wy, wz, 0]);
    if (c) { touched.add(c); for (const [ox, oz] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const n = chunks.get(ck(c.cx + ox, c.cz + oz)); if (n) touched.add(n); } }
    if (Math.random() < 0.08) { const dr = dropsFor(id, null); if (dr) for (const st of dr) dropItem(st, wx + 0.5, wy + 0.5, wz + 0.5, true); }
  }
  // rebuild the crater's own chunk at once; the surrounding chunks touched for AO/light seams stream in over the next
  // frames (worker when enabled) instead of stalling this explosion for ~9 synchronous mesh builds.
  const ccx = Math.floor(cx / CS), ccz = Math.floor(cz / CS);
  for (const c of touched) {
    computeLights(c);
    if (c.cx === ccx && c.cz === ccz) buildMeshSoon(c); else c.dirty = true;
  }
  // blocks left hanging over the crater: sand/gravel fall, plants/torches/doors/lanterns/ladders pop off
  for (let i = 0; i < removed.length; i += 3) {
    const wx = removed[i], wy = removed[i + 1], wz = removed[i + 2], a = getBlock(wx, wy + 1, wz);
    if (a && !getBlock(wx, wy, wz) && B[a].gravity) fallColumn(wx, wy + 1, wz);
  }
  popUnsupportedAll(removed);
  if (typeof explosionFx === 'function') explosionFx(cx + 0.5, cy + 0.5, cz + 0.5, power); else { burstColor(cx - 1, cy - 1, cz - 1, 0x777777, 30); burstColor(cx, cy, cz, 0xffaa33, 20); }
  const center = new THREE.Vector3(cx + 0.5, cy + 0.5, cz + 0.5);
  const hitEnt = (pos, h, fn) => { const d = pos.clone().add(new THREE.Vector3(0, h / 2, 0)).sub(center), dist = d.length(); if (dist < power * 2) fn((power * 2 - dist) / (power * 2), d.normalize()); };
  hitEnt(player.pos, 1.8, (f, d) => { player.hurtCD = 0; hurtPlayer(Math.round(f * power * 7), undefined, undefined, 'tnt'); player.vel.addScaledVector(d, f * 16); });
  for (let i = mobs.length - 1; i >= 0; i--) { const m = mobs[i]; hitEnt(m.pos, m.def.h, (f, d) => { m.hurt = 0; damageMob(m, Math.round(f * power * 7), cx, cz); m.vel.addScaledVector(d, f * 14); }); }
  for (const e of droppedItems) hitEnt(e.pos, 0.2, (f, d) => e.vel.addScaledVector(d, f * 10));
}
function dropContainer(x, y, z) {
  const key = contKey(x, y, z), c = world.containers[key]; if (!c) return;
  if (c.type === 'chest' && typeof chestCloseFx === 'function') chestCloseFx();
  for (const s of c.slots) if (s) dropItem(s, x + 0.5, y + 0.5, z + 0.5, true);
  delete world.containers[key];
}

// ================= MINING / PLACING =================
function toolOf(s) { return s ? itemDef(s.id).tool : null; }
function canHarvest(id, s) { const b = B[id], t = toolOf(s); return !b.tier || (t && t.type === b.tool && t.tier >= b.tier); }
function breakTime(id, s) {
  const b = B[id]; if (b.h < 0) return -1; if (b.h === 0) return 0;
  const t = toolOf(s), right = t && t.type === b.tool;
  let speed = right ? t.speed : 1;
  if (t && t.type === 'sword' && b.leaves) speed = 1.5;
  if (player.inWater) speed /= 5; if (!player.onGround && !player.fly) speed /= 5;
  return b.h * (canHarvest(id, s) ? 1.5 : 5) / speed;
}
function dropsFor(id, s) {
  const b = B[id];
  if (!canHarvest(id, s)) return null;
  if (s && itemDef(s.id).shears) {
    if (b.leaves) return [stack(id, 1)];
    if (id === BL.vine) return [stack(BL.vine, 1)];
  }
  if (b.drop === null) return null;
  if (typeof b.drop === 'function') {
    const r = b.drop(); if (!r) return null;
    return Array.isArray(r[0]) ? r.map(([k, n]) => stack(itemId(k), n)) : [stack(itemId(r[0]), r[1])];
  }
  return [stack(b.drop ?? id, 1)];
}
function blockXP(id) {
  if (id === BL.coal_ore) return 1;
  if (id === BL.iron_ore || id === BL.gold_ore || id === BL.nether_gold_ore || id === BL.nether_quartz_ore) return 2;
  if (id === BL.diamond_ore || id === BL.emerald_ore || id === BL.ancient_debris) return 4;
  return 0;
}
function breakBlock(h) {
  if (B[h.id].doorTop && B[getBlock(h.x, h.y - 1, h.z)]?.door) h = { ...h, y: h.y - 1, id: getBlock(h.x, h.y - 1, h.z) };  // a door breaks as one
  const id = h.id, s = held();
  if (B[id].bed) {                                                       // a bed breaks as one piece
    const bd = B[id].bed, ox = h.x + (bd.head ? -1 : 1) * HDIR[bd.f][0], oz = h.z + (bd.head ? -1 : 1) * HDIR[bd.f][1];
    setBlock(h.x, h.y, h.z, 0);
    const o = getBlock(ox, h.y, oz); if (o && B[o].bed && B[o].bed.f === bd.f) setBlock(ox, h.y, oz, 0);
    if (world.mode === 'survival') dropItem(stack(ITN.bed, 1), h.x + 0.5, h.y + 0.3, h.z + 0.5, true);
    burst(h.x, h.y, h.z, id); sndc(SFX.block('break', id), blockFreq(id), 0.18, 0.5, h.x + 0.5, h.y + 0.5, h.z + 0.5);
    return;
  }
  if (id === BL.tnt) { setBlock(h.x, h.y, h.z, 0); chat('§6Hsssss...'); sndc('fuse', 4000, 1.2, 0.15, h.x + 0.5, h.y + 0.5, h.z + 0.5); const g = worldGen; setTimeout(() => { if (playing && g === worldGen) explode(h.x, h.y, h.z, 3); }, 1600); return; }
  if (world.mode === 'survival') {
    const dr = dropsFor(id, s);
    if (dr) for (const st of dr) dropItem(st, h.x + 0.5, h.y + 0.3, h.z + 0.5, true);
    const xp = blockXP(id); if (xp) gainXP(xp);
    if (B[id].h > 0 && (toolOf(s) || (s && itemDef(s.id).shears))) damageHeld();
    player.exhaustion += 0.005;
    dropContainer(h.x, h.y, h.z);
  } else delete world.containers[contKey(h.x, h.y, h.z)];
  setBlock(h.x, h.y, h.z, 0);
  if (B[id].door && B[getBlock(h.x, h.y + 1, h.z)]?.doorTop) setBlock(h.x, h.y + 1, h.z, 0);
  popUnsupported(h.x, h.y, h.z);
  burst(h.x, h.y, h.z, id); sndc(SFX.block('break', id), blockFreq(id), 0.18, 0.5, h.x + 0.5, h.y + 0.5, h.z + 0.5);
}
// can this block carry something standing on its top face (torch, door, standing lantern)?
const supportsTop = id => !!id && (B[id].solid || COVER[id * 6 + 3] === 1);
const supportsBottom = id => !!id && (B[id].solid || COVER[id * 6 + 2] === 1 || !!B[id].conn);
// after the block at (x,y,z) is removed/replaced: whatever depended on it for support pops off (doors/torches/plants/standing
// lanterns on top, hanging lanterns below, ladders on its sides). noDrop: remote/bulk edits that must not duplicate items.
function popBed(x, y, z, id, noDrop) {
  const bd = B[id].bed; if (!bd) return;
  const ox = x + (bd.head ? -1 : 1) * HDIR[bd.f][0], oz = z + (bd.head ? -1 : 1) * HDIR[bd.f][1];
  setBlock(x, y, z, 0);
  const o = getBlock(ox, y, oz); if (o && B[o].bed && B[o].bed.f === bd.f) setBlock(ox, y, oz, 0);
  if (!noDrop && world.mode === 'survival') dropItem(stack(ITN.bed, 1), x + 0.5, y + 0.3, z + 0.5, true);
}
function popUnsupported(x, y, z, noDrop) {
  const pop = (px, py, pz, id) => {
    setBlock(px, py, pz, 0);
    if (B[id].door && B[getBlock(px, py + 1, pz)]?.doorTop) setBlock(px, py + 1, pz, 0);
    if (!noDrop && world.mode === 'survival' && B[id].drop !== null && !B[id].doorTop) dropItem(stack(B[id].item ?? id), px + 0.5, py + 0.4, pz + 0.5, true);
  };
  const here = getBlock(x, y, z), hb = here && B[here];
  const up = getBlock(x, y + 1, z);
  if (up) {
    const u = B[up];
    if (u.bed) { if (!supportsTop(here)) popBed(x, y + 1, z, up, noDrop); }
    else if ((u.door || u.lantern === 0 || u.shape === 'torch') && !supportsTop(here)) pop(x, y + 1, z, up);
    else if (u.anySoil ? !u.fire && !supportsTop(here) : u.shape === 'cross' && up !== BL.glow_berries && !(here && (here === BL.grass || here === BL.dirt || here === up || hb.solid))) pop(x, y + 1, z, up);
    else if (u.doorTop && !(hb && hb.door)) setBlock(x, y + 1, z, 0);             // orphaned upper door half
  }
  const dn = getBlock(x, y - 1, z);
  if (dn && B[dn].lantern === 1 && !supportsBottom(here)) pop(x, y - 1, z, dn);
  else if (dn && B[dn].door && !(hb && hb.doorTop)) pop(x, y - 1, z, dn);      // door lost its upper half
  for (let f = 0; f < 4; f++) {
    const lx = x - HDIR[f][0], lz = z - HDIR[f][1], l = getBlock(lx, y, lz);
    if (l && B[l].ladder === f && !(hb && hb.solid)) pop(lx, y, lz, l);
  }
  for (let f = 0; f < 4; f++) {                                        // an orphaned bed half (partner broken elsewhere)
    const nx = x + HDIR[f][0], nz = z + HDIR[f][1], n = getBlock(nx, y, nz);
    if (!n || !B[n].bed) continue;
    const bd = B[n].bed, ox = nx + (bd.head ? -1 : 1) * HDIR[bd.f][0], oz = nz + (bd.head ? -1 : 1) * HDIR[bd.f][1];
    const o = getBlock(ox, y, oz);
    if (!o || !B[o].bed || B[o].bed.f !== bd.f) popBed(nx, y, nz, n, noDrop);
  }
}
// after a bulk/quiet edit: flat [x,y,z,...] list of changed cells -> pop anything left without support
function popUnsupportedAll(cells, noDrop) {
  for (let i = 0; i < cells.length; i += 3) { const y = cells[i + 1]; if (y >= 0 && y < CH) popUnsupported(cells[i], y, cells[i + 2], noDrop); }
}
// horizontal direction index (HDIR) the player is facing
function yawDir() { const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); return Math.abs(fx) > Math.abs(fz) ? (fx < 0 ? 0 : 1) : (fz < 0 ? 2 : 3); }
// direction index pointing from the target cell back to the clicked block (for wall-mounted things)
const towardClicked = face => face[0] === 1 ? 0 : face[0] === -1 ? 1 : face[2] === 1 ? 2 : face[2] === -1 ? 3 : -1;
// right-click on doors/trapdoors: toggle open state (both halves of a door share the lower half's id)
function toggleOpenable(h) {
  let x = h.x, y = h.y, z = h.z, id = h.id;
  if (B[id].doorTop) { const lo = getBlock(x, y - 1, z); if (!B[lo]?.door) return false; y--; id = lo; }
  const d = B[id], st = d.door || d.trapdoor; if (!st) return false;
  const nid = (d.door ? DOOR_OF : TRAP_OF)[(1 - st.open) * 4 + st.f];
  setBlock(x, y, z, nid);
  sndc(st.open ? 'door_close' : 'door_open', st.open ? 260 : 340, 0.12, 0.45, x + 0.5, y + 0.5, z + 0.5); swingT = 1;
  return true;
}
// does a box list placed in cell (x,y,z) overlap the player or a mob?
function boxesBlocked(x, y, z, boxes) {
  const ents = [[player.pos, PW, PH], ...mobs.map(m => [m.pos, m.def.hw, m.def.h])];
  for (const b of boxes) for (const [p, hw, hh] of ents)
    if (x + b[3] > p.x - hw && x + b[0] < p.x + hw && y + b[4] > p.y && y + b[1] < p.y + hh && z + b[5] > p.z - hw && z + b[2] < p.z + hw) return true;
  return false;
}
const FULL_BOX = [[0, 0, 0, 1, 1, 1]];
function equipArmor(s, d) {
  const slot = d.armor.slot, cur = inv.armor[slot];
  inv.armor[slot] = s; inv.slots[sel] = cur || null; hudDirty = true;
}
function useItem() {
  const h = raycast(), s = held(), d = s && itemDef(s.id);
  swingT = 1;
  if (d && d.armor && world.mode !== 'spectator') { equipArmor(s, d); sndc('equip', 520, 0.09, 0.35); return; }
  if (s && s.id === ITN.fishing_rod) { fishUse(); return; }
  if (typeof mobInteract === 'function') {                              // feed / breed animals
    const mh = raycastMobs(camera.position, lookDir(), 4);
    if (mh && (!h || mh.t < h.t) && mobInteract(mh.mob, s, d)) return;
  }
  if (s && typeof farmUse === 'function' && farmUse(h, s, d)) return;    // hoe, seeds, bone meal, beds
  if (h && !player.sneak && toggleOpenable(h)) return;
  if (h && B[h.id].use && !player.sneak) {
    if (B[h.id].use === 'table') openScreen('table');
    else {
      const key = contKey(h.x, h.y, h.z);
      const c = world.containers[key] ||= B[h.id].use === 'chest' ? { type: 'chest', slots: new Array(27).fill(null) } : { type: 'furnace', slots: [null, null, null], burn: 0, burnMax: 1, cook: 0 };
      c.at = [h.x, h.y, h.z];
      openScreen(c.type, c);
    }
    return;
  }
  if (s && d && d.dye && world.mode !== 'spectator') {               // dye on water: tint the nearby water body (js/main.js dyeWater)
    const w = raycast(5, true);
    if (w && isWater(w.id) && typeof dyeWater === 'function' && dyeWater(w.x, w.y, w.z, d.dye)) { swingT = 1; sndc('step_water', 420, 0.12, 0.35, w.x + 0.5, w.y + 0.5, w.z + 0.5); if (world.mode === 'survival') consumeHeld(); hudDirty = true; return; }
  }
  if (s && (s.id === ITN.bucket || isWaterBucket(s.id))) {      // buckets: scoop up a water source (keeping its colour) / pour one out
    const surv = world.mode === 'survival';
    if (s.id === ITN.bucket) {
      const w = raycast(5, true); if (!w || !isWaterSource(w.id)) return;
      const fb = WBUCKET[WATER_COL[w.id]] || ITN.water_bucket;
      setBlock(w.x, w.y, w.z, 0); sndc('step_water', 300, 0.15, 0.4, w.x + 0.5, w.y + 0.5, w.z + 0.5);
      if (surv) { if (s.count <= 1) inv.slots[sel] = { id: fb, count: 1 }; else { consumeHeld(); if (addItem(fb, 1)) dropItem({ id: fb, count: 1 }, player.pos.x, player.pos.y + 1.4, player.pos.z); } hudDirty = true; }
    } else {
      if (!h) return;
      let x = h.x + h.face[0], y = h.y + h.face[1], z = h.z + h.face[2];
      if (B[h.id].replace) { x = h.x; y = h.y; z = h.z; }
      const cur = getBlock(x, y, z);
      if (cur && !B[cur].liquid && !B[cur].replace && B[cur].shape !== 'cross') return;
      if (cur === BL.lava) setBlock(x, y, z, BL.obsidian); else setBlock(x, y, z, waterOfLevel(0, IT[s.id].wcol | 0));
      sndc('step_water', 240, 0.15, 0.4, x + 0.5, y + 0.5, z + 0.5);
      if (surv) { inv.slots[sel] = { id: ITN.bucket, count: 1 }; hudDirty = true; }
    }
    return;
  }
  if (d && d.food && world.mode === 'survival') {
    if (player.hunger >= 20) return;
    if (!eatDone) { if (!eating) { eating = { slot: sel, id: s.id, t: 0 }; } eating.hold = 0.3; swingT = 0; return; }
    eatDone = false; finishEating(s, d); return;
  }
  if (!h || !s || !isBlockId(s.id)) return;
  const b = B[s.id], hb = B[h.id];
  const placed = () => { placeT = 1; sndc(SFX.block('place', s.id), blockFreq(s.id), 0.1, 0.45, x + 0.5, y + 0.5, z + 0.5); if (world.mode === 'survival') consumeHeld(); hudDirty = true; };
  // slab onto the matching half of a same-material slab -> full block
  if (b.slab !== undefined && hb.slab !== undefined && hb.full === b.full && h.face[1] === (hb.slab ? -1 : 1)) {
    if (boxesBlocked(h.x, h.y, h.z, FULL_BOX)) return;
    setBlock(h.x, h.y, h.z, b.dfull ?? b.full); placed(); return;
  }
  let x = h.x + h.face[0], y = h.y + h.face[1], z = h.z + h.face[2];
  if (hb.replace) { x = h.x; y = h.y; z = h.z; }
  const cur = getBlock(x, y, z);
  if (b.slab !== undefined && cur && B[cur].slab !== undefined && B[cur].full === b.full) {     // second half into a slab cell
    if (boxesBlocked(x, y, z, FULL_BOX)) return;
    setBlock(x, y, z, b.dfull ?? b.full); placed(); return;
  }
  if (cur && !B[cur].liquid && !B[cur].replace) return;
  const below = getBlock(x, y - 1, z), upperHalf = h.face[1] === -1 || (h.face[1] === 0 && h.hy > 0.5);
  let pid = s.id;
  if (b.use === 'chest') pid = CHEST_OF[HOPP[yawDir()]];   // front faces the player, lid hinges away
  if (b.shape === 'torch' && !supportsTop(below)) return;
  if (b.anySoil ? !supportsTop(below) : b.shape === 'cross' && !(b.soil ? b.soil.some(k => BL[k] === below) : [BL.grass, BL.dirt].includes(below))) return;
  if (b.slab !== undefined) pid = SLAB_OF[b.full][upperHalf ? 1 : 0];
  else if (b.stairs) pid = STAIRS_OF[b.stairs.fam][(upperHalf ? 4 : 0) + yawDir()];
  else if (b.trapdoor) { const w = towardClicked(h.face); pid = TRAP_OF[w >= 0 ? w : HOPP[yawDir()]]; }
  else if (b.ladder !== undefined) { const w = towardClicked(h.face); if (w < 0 || !hb.solid) return; pid = LADDER_OF[w]; }
  else if (b.lantern !== undefined) {
    const above = getBlock(x, y + 1, z), hang = h.face[1] === -1 || !supportsTop(below);
    if (hang ? !supportsBottom(above) : !supportsTop(below)) return;
    pid = hang ? BL.lantern_hanging : BL.lantern;
  } else if (b.door) {
    const top = getBlock(x, y + 1, z);
    if (!supportsTop(below) || (top && !B[top].liquid && !B[top].replace) || y + 1 >= CH) return;
    pid = DOOR_OF[yawDir()];
    if (boxesBlocked(x, y, z, B[pid].boxes) || boxesBlocked(x, y + 1, z, B[pid].boxes)) return;
    setBlock(x, y, z, pid); setBlock(x, y + 1, z, BL.oak_door_top); placed(); return;
  }
  const cb = b.solid ? FULL_BOX : b.shape === 'box' ? (b.conn ? shapeAt(x, y, z, pid, true) : B[pid].cboxes) : null;
  if (cb && boxesBlocked(x, y, z, cb)) return;
  setBlock(x, y, z, pid); placed();
}
// ================= BOW =================
function updateBow(dt, controls) {
  if (!controls) { bowActive = false; bowDraw = 0; return; }
  const s = held(), isBow = s && s.id === ITN.bow;
  if (isBow && mouse.right) {
    if (!bowActive) { bowActive = true; bowDraw = 0; }
    bowDraw = Math.min(1, bowDraw + dt / 0.9);
    if (bowDraw > 0.05) swingT = Math.max(swingT, 0.25);
    return;
  }
  if (!bowActive) return;
  const power = bowDraw;
  bowActive = false; bowDraw = 0;
  if (!isBow || power < 0.12) return;
  if (world.mode !== 'creative' && countItem(ITN.arrow) <= 0) { chat('§cYou have no arrows.'); return; }
  if (world.mode !== 'creative') takeItem(ITN.arrow, 1);
  if (typeof playerArrow === 'function') playerArrow(power);
  damageHeld();
}
// ================= FISHING =================
const fishState = { active: false, x: 0, y: 0, z: 0, baseY: 0, wait: 0, caught: false, bob: 0 };
let fishBobber = null, fishLine = null;
function fishLineMesh() {
  if (fishLine) return fishLine;
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  fishLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe6e6dc, transparent: true, opacity: 0.7 }));
  fishLine.frustumCulled = false; fishLine.visible = false; scene.add(fishLine); return fishLine;
}
function fishBobberMesh() {
  if (fishBobber) return fishBobber;
  const g = new THREE.Group();
  const white = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: 0xf4f2ea }));
  const red = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: 0xd63c3c }));
  red.position.y = 0.12; g.add(white, red); g.visible = false; scene.add(g); fishBobber = g; return g;
}
function fishClear() { fishState.active = false; fishState.caught = false; if (fishBobber) fishBobber.visible = false; if (fishLine) fishLine.visible = false; }
function fishLoot() {
  const r = Math.random();
  if (r < 0.62) return { id: ITN.cod, n: 1 };
  if (r < 0.84) return { id: ITN.salmon, n: 1 };
  if (r < 0.94) return { id: itemId(['string', 'leather', 'bone', 'stick'][(Math.random() * 4) | 0]), n: 1 };
  return { id: itemId(['iron_ingot', 'gold_ingot', 'diamond'][(Math.random() * 3) | 0]), n: 1 };
}
function fishCast() {
  const h = raycast(24, true);
  if (!h || !isWater(h.id)) { chat('§7Cast the line into water.'); return; }
  const g = fishBobberMesh(), ln = fishLineMesh();
  const x = h.x + 0.5, y = h.y + 0.82, z = h.z + 0.5;
  g.position.set(x, y, z); g.visible = true; ln.visible = true;
  Object.assign(fishState, { active: true, x, y, z, baseY: y, wait: 4 + Math.random() * 11, caught: false, bob: 0 });
  sndc('throw', 360, 0.08, 0.25, x, y, z); swingT = 1;
}
function fishReel() {
  if (!fishState.active) return;
  const caught = fishState.caught, x = fishState.x, y = fishState.y, z = fishState.z;
  fishClear();
  if (!caught) { chat('§7You reel in an empty line.'); sndc('step_water', 300, 0.1, 0.2, x, y, z); return; }
  const loot = fishLoot(), left = addItem(loot.id, loot.n);
  if (left) dropItem(stack(loot.id, left), player.pos.x, player.pos.y + 1.2, player.pos.z);
  chat('§bYou caught ' + itemDef(loot.id).n + (loot.n > 1 ? ' x' + loot.n : '') + '!');
  gainXP(1 + Math.random() * 4);
  damageHeld();
  sndc('step_water', 900, 0.15, 0.4, x, y, z);
}
function fishUse() {
  if (fishState.active) { if (mouse.rightPressed) fishReel(); return; }
  if (mouse.rightPressed) fishCast();
}
function updateFishing(dt) {
  if (!fishState.active) return;
  if (currentDim || !isWater(getBlock(Math.floor(fishState.x), Math.floor(fishState.y), Math.floor(fishState.z)))) {
    fishClear(); chat('§7The line went slack.'); return;
  }
  if (Math.hypot(player.pos.x - fishState.x, player.pos.z - fishState.z) > 30) { fishClear(); chat('§7The line snapped.'); return; }
  fishState.bob += dt;
  if (fishBobber) fishBobber.position.y = fishState.baseY + 0.04 + Math.sin(fishState.bob * 3) * 0.05 - (fishState.caught ? 0.13 : 0);
  if (fishLine) {
    const p = fishLine.geometry.attributes.position.array;
    p[0] = camera.position.x; p[1] = camera.position.y - 0.15; p[2] = camera.position.z;
    p[3] = fishState.x; p[4] = fishState.baseY + 0.1; p[5] = fishState.z;
    fishLine.geometry.attributes.position.needsUpdate = true;
  }
  if (!fishState.caught) {
    fishState.wait -= dt;
    if (fishState.wait <= 0) { fishState.caught = true; sndc('step_water', 760, 0.12, 0.35, fishState.x, fishState.y, fishState.z); if (typeof spawnSplash === 'function') spawnSplash(fishState.x, fishState.baseY - 0.4, fishState.z, 0.3); }
  } else if (Math.random() < dt * 3 && typeof burstColor === 'function') burstColor(fishState.x, fishState.baseY + 0.1, fishState.z, 0x8fd8ff, 2);
}

function dropHeld(all) {
  const s = held(); if (!s) return;
  const n = all ? s.count : 1, d = lookDir();
  dropItem({ ...s, count: n }, player.pos.x, player.pos.y + 1.4, player.pos.z, false, d.multiplyScalar(5).add(new THREE.Vector3(0, 1.5, 0)));
  consumeHeld(n); swingT = 1;
}
function attack() {
  attackCD = 0.35;
  swingT = 1;
  const o = camera.position, dir = lookDir();
  const bh = raycast(), mh = raycastMobs(o, dir, 3.5);
  if (mh && (!bh || mh.t < bh.t)) {
    const s = held(), d = s && itemDef(s.id);
    const dmg = (d && d.dmg) || 1, crit = !player.onGround && player.vel.y < 0;
    damageMob(mh.mob, dmg * (crit ? 1.5 : 1), player.pos.x, player.pos.z, true);
    if (crit) burstColor(mh.mob.pos.x - 0.5, mh.mob.pos.y + 0.8, mh.mob.pos.z - 0.5, 0xffffff, 6);
    if (d && d.dur) damageHeld();
    player.exhaustion += 0.1;
    return true;
  }
  return false;
}
const blockFreq = id => id === BL.glass || id === BL.ice ? 4000 : B[id].leaves || B[id].shape === 'cross' ? 2500 : [BL.sand, BL.snow, BL.wool, BL.gravel].includes(id) ? 1800 : B[id].tool === 'pickaxe' ? 1100 : 700;

// ================= CRACK OVERLAY =================
const crackGeo = new THREE.BoxGeometry(1.004, 1.004, 1.004), crackBaseUV = crackGeo.attributes.uv.array.slice();
const crackMesh = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({ map: atlasTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
crackMesh.visible = false; scene.add(crackMesh);
let crackStage = -1;
function setCrack(stage) {
  if (stage === crackStage) return; crackStage = stage;
  const [tu, tv] = tileUV(TILE['crack' + stage]), uv = crackGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, tu + crackBaseUV[i * 2] / ATLAS_N, tv + crackBaseUV[i * 2 + 1] / ATLAS_N);
  uv.needsUpdate = true;
}
const highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
scene.add(highlight);

// ================= FIRST-PERSON HAND =================
// handRoot sits at the fist in camera space; the arm (skin forearm + shirt sleeve) runs back from it along +z,
// and the held item (extruded sprite or mini block) hangs off itemHolder at the fist.
const handScene = new THREE.Scene(), handCam = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
let handMesh = null, handId = -1, handKind = 'arm', handSwingP = 1, handPrevSwingT = 0; // handSwingP: swing progress 0..1 (1 = idle)
const handRoot = new THREE.Group(), armGroup = new THREE.Group(), itemHolder = new THREE.Group();
function shadedBox(w, h, d, z0) {
  const g = new THREE.BoxGeometry(w, h, d).translate(0, 0, z0 + d / 2), sh = [0.8, 0.8, 1, 0.55, 0.9, 0.7], col = [];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) col.push(sh[f], sh[f], sh[f]);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const armMat = new THREE.MeshBasicMaterial({ map: getSkin('player_skin'), vertexColors: true });
const sleeveMat = new THREE.MeshBasicMaterial({ map: getSkin('player_shirt'), vertexColors: true });
const armMesh = new THREE.Mesh(shadedBox(0.13, 0.13, 0.36, -0.05), armMat);
const sleeveMesh = new THREE.Mesh(shadedBox(0.145, 0.145, 0.5, 0.3), sleeveMat);
armGroup.add(armMesh, sleeveMesh); handRoot.add(armGroup, itemHolder); handScene.add(handRoot);
// orientation for a flat item: sprite diagonal (handle -> head) along D, sprite face normal along N (camera space)
function spriteBasis(D, N) {
  const d = new THREE.Vector3(...D).normalize(), n = new THREE.Vector3(...N);
  n.addScaledVector(d, -n.dot(d)).normalize();
  const v = new THREE.Vector3().crossVectors(n, d), ex = d.clone().sub(v).normalize(), ey = d.clone().add(v).normalize();
  return new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, n));
}
// per-kind pose: fist position + arm rotation in camera space, item offset/orientation relative to the fist
const HAND_POSE = {
  arm: { p: [0.27, -0.2, -0.48], r: [0.7, 0.5, 0.35] },
  cube: { p: [0.3, -0.25, -0.54], r: [0.8, 0.45, 0.3], ip: [-0.01, 0.08, -0.04], ir: new THREE.Euler(0.12, Math.PI / 4 + 0.1, 0) },
  flat: { p: [0.3, -0.25, -0.54], r: [0.8, 0.45, 0.3], ip: [0, 0.01, 0], ir: spriteBasis([-0.35, 0.85, -0.45], [-0.35, 0.1, 0.93]) },
};
const HAND_SIZE = 0.24, HAND_GRIP = [4.5, 11.5]; // grip pixel of tool sprites (handle end)
// held item model with its grip at the origin; flat sprites lie in XY with the handle->head diagonal along (1,1,0).
// Upright sprites (torch, plants, food) are turned onto that diagonal. Shared by the first-person hand and the avatar.
function heldItemMesh(id, size, mat) {
  const g = itemGeometry(id, size), m = new THREE.Mesh(g.geo, mat || (g.flat ? itemMatFlat : itemMatCube));
  m.userData.flat = g.flat;
  if (g.flat) {
    const d = itemDef(id), tool = !!(d.tool || id === ITN.stick || id === ITN.arrow || id === ITN.bone), upright = !tool;
    const sz = tool ? 1 : isBlockId(id) ? (d.lantern !== undefined ? 0.7 : d.door || d.conn || d.ladder !== undefined ? 0.8 : 1) : 0.75, S = size * 1.6 * sz;
    const [gx, gy] = tool ? HAND_GRIP : isBlockId(id) ? [7.5, 13.5] : [8, 15];
    const v = new THREE.Vector3(-(gx / 16 - 0.5) * S, -(0.5 - gy / 16) * S, 0);
    m.rotation.z = upright ? -Math.PI / 4 : 0; v.applyAxisAngle(new THREE.Vector3(0, 0, 1), m.rotation.z);
    m.position.copy(v); m.scale.setScalar(sz);
  }
  return m;
}
function updateHandModel() {
  const s = held(), id = s ? s.id : 0;
  if (id === handId) return; handId = id;
  if (handMesh) { itemHolder.remove(handMesh); handMesh = null; }
  if (!id) { handKind = 'arm'; return; }
  handMesh = heldItemMesh(id, g0Size(id));
  handKind = handMesh.userData.flat ? 'flat' : 'cube';
  itemHolder.add(handMesh);
}
const g0Size = id => itemIsFlat(id) ? HAND_SIZE : 0.2;   // 3D block/shape items share the cube size (a slab = half a cube)
function updateHand(dt, moving) {
  updateHandModel();
  // swing: restart whenever swingT is re-triggered (attack/place/use) and loop continuously while mining
  if (swingT > handPrevSwingT + 0.2) handSwingP = 0;
  handPrevSwingT = swingT;
  if (mine && mouse.left && handSwingP >= 1) handSwingP = 0;
  handSwingP = Math.min(1, handSwingP + dt / 0.3);
  player.bob = moving && player.onGround && S.bob ? (player.bob || 0) + dt * 9 : (player.bob || 0) * 0.9;
  const bx = Math.sin(player.bob) * 0.025, by = -Math.abs(Math.cos(player.bob)) * 0.025;
  handAnimPre(dt);
  const k = handKind, P = HAND_POSE[k];
  const f = handSwingP < 1 ? handSwingP : 0, sq = Math.sqrt(f), s1 = Math.sin(sq * Math.PI), s2 = Math.sin(f * f * Math.PI);
  handRoot.position.set(P.p[0] + bx - 0.2 * s1, P.p[1] + by + 0.1 * Math.sin(sq * Math.PI * 2), P.p[2] - 0.12 * Math.sin(f * Math.PI));
  handRoot.rotation.set(-1.0 * s1, 0.35 * s2, -0.3 * s1);
  armGroup.rotation.set(...P.r);
  if (P.ip) { itemHolder.position.set(...P.ip); itemHolder.rotation.copy(P.ir); }
  handAnimPost(k);
  let l = lightAt(player.pos.x, player.pos.y + 1.4, player.pos.z);
  l = Math.max(l, (feel.light || 0) * 0.95);
  for (const m of [armMat, sleeveMat, itemMatCube, itemMatFlat]) m.color.setScalar(l);
}

// ================= UPDATE =================
let lastSpaceTap = 0, lastWTap = 0;
function updatePlayer(dt, controls) {
  const p = player.pos, v = player.vel, creative = world.mode === 'creative';
  const here = chunks.get(ck(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4));
  if (!here || !here.meshed || player.dead) { v.set(0, 0, 0); return; }
  const headId = getBlock(Math.floor(p.x), Math.floor(p.y + EYE), Math.floor(p.z));
  const feetId = getBlock(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z));
  player.inWater = isWater(feetId) || isWater(getBlock(Math.floor(p.x), Math.floor(p.y + 0.9), Math.floor(p.z)));
  const inLava = feetId === BL.lava || getBlock(Math.floor(p.x), Math.floor(p.y + 0.9), Math.floor(p.z)) === BL.lava;
  const K = controls ? keys : {};
  let fx = 0, sx = 0;
  if (K.KeyW) fx += 1; if (K.KeyS) fx -= 1; if (K.KeyD) sx += 1; if (K.KeyA) sx -= 1;
  player.sneak = !!(K.ShiftLeft || K.ShiftRight) && !player.fly;
  if (!K.KeyW || player.sneak || (player.hunger <= 6 && !creative)) player.sprint = false;
  if (K.KeyR && K.KeyW && !player.sneak) player.sprint = true;
  const sp = (player.fly ? (player.sprint ? 22 : 11) : (player.inWater || inLava) ? 2.4 : player.sneak ? 1.3 : player.sprint ? 5.6 : 4.3) * (player.speedMul || 1);
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  let wx = -sin * fx + cos * sx, wz = -cos * fx - sin * sx;
  const len = Math.hypot(wx, wz); if (len > 0) { wx = wx / len * sp; wz = wz / len * sp; }
  const accel = Math.min(1, dt * (player.onGround || player.fly ? 16 : (player.inWater ? 6 : 3)));
  v.x += (wx - v.x) * accel; v.z += (wz - v.z) * accel;
  if (player.fly) v.y = ((K.Space ? 1 : 0) - (K.KeyC || K.ShiftLeft ? 1 : 0)) * sp * 0.8;
  if (player.inWater && !player.fly && typeof waterFlowVec === 'function') { const fv = waterFlowVec(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)); v.x += fv[0] * 14 * dt; v.z += fv[1] * 14 * dt; }
  if (player.fly) {}
  else if (player.inWater || inLava) { v.y -= 9 * dt; v.y *= 1 - 3 * dt; if (K.Space) v.y = Math.min(v.y + 30 * dt, 3.5);
    // hop out: at the surface (head in air) or standing on the bottom of shallow water, Space gives a small jump boost
    if (K.Space && player.inWater && !inLava && v.y > -1 && (player.onGround || !isWater(getBlock(Math.floor(p.x), Math.floor(p.y + 1.5), Math.floor(p.z))))) v.y = Math.max(v.y, 7.2);
    player.fallStart = null; }
  else { v.y -= 28 * dt; if (v.y < -60) v.y = -60; if (K.Space && player.onGround) { v.y = 8.6; player.exhaustion += player.sprint ? 0.2 : 0.05; if (player.sprint) { v.x -= sin * 2; v.z -= cos * 2; } } }
  // ladders: standing in a ladder cell slows falls, forward/jump climbs, sneaking holds position
  const ladderId = getBlock(Math.floor(p.x), Math.floor(p.y + 0.05), Math.floor(p.z)), ladderId2 = getBlock(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z));
  player.onLadder = !player.fly && !player.inWater && (B[ladderId]?.ladder !== undefined || B[ladderId2]?.ladder !== undefined);
  if (player.onLadder) {
    if (K.Space || fx > 0) v.y = 3.2;
    else if (player.sneak) v.y = Math.max(v.y, 0);
    else v.y = Math.max(v.y, -2.6);
    player.fallStart = null;
    v.x *= 0.85; v.z *= 0.85;
  }

  const wasGround = player.onGround;
  player.onGround = false;
  const ox = p.x, oz = p.z, oy = p.y;
  if (moveBox(p, PW, PH, 'y', v.y * dt)) { if (v.y < 0) player.onGround = true; v.y = 0; }
  // sneaking stops you walking off edges
  const edgeSafe = ax => { if (!(player.sneak && wasGround)) return; if (!boxHits(p.x, p.y - 0.6, p.z, PW - 0.05, 0.5)) p[ax] = ax === 'x' ? ox : oz; };
  // horizontal move with auto step-up (<= 0.6: slabs, stair steps) while walking on the ground
  const moveH = (ax, amt) => {
    const sx = p.x, sy = p.y, sz = p.z;
    if (!moveBox(p, PW, PH, ax, amt)) return false;
    if (player.fly || !(wasGround || player.onGround) || v.y > 0.01 || player.inWater) return true;
    const bx = p.x, by = p.y, bz = p.z;
    p.set(sx, sy, sz);
    if (moveBox(p, PW, PH, 'y', 0.6)) { p.set(bx, by, bz); return true; }  // no head room
    const blocked = moveBox(p, PW, PH, ax, amt);
    moveBox(p, PW, PH, 'y', -0.6);
    const gain = Math.abs(p[ax] - (ax === 'x' ? bx : bz));
    if (gain < 1e-4 || p.y - sy < 1e-3) { p.set(bx, by, bz); return true; }
    feel.step = (feel.step || 0) - (p.y - sy); player.onGround = true;
    return blocked;
  };
  if (moveH('x', v.x * dt)) v.x = 0; edgeSafe('x');
  if (moveH('z', v.z * dt)) v.z = 0; edgeSafe('z');
  if (player.onGround && player.fly && !creative && !player.canFly) player.fly = false;
  // fall damage
  if (!player.onGround && !player.fly && !player.inWater) player.fallStart = Math.max(player.fallStart ?? oy, oy);
  if (player.onGround) {
    if (player.fallStart !== null) { const fall = player.fallStart - p.y; landDip(fall); if (fall > 0.6) { footstep(stepGround(p.x, p.y, p.z), p.x, p.y, p.z, Math.min(1.6, 0.35 + fall * 0.18) * (player.sneak ? 0.5 : 1), 0.8 - Math.min(0.25, fall * 0.03)); stepDist = 0; } }
    if (player.fallStart !== null && !creative) {
      const fall = player.fallStart - p.y;
      if (fall > 3.4) hurtPlayer(Math.floor(fall - 3), undefined, undefined, 'fall');
      if (fall > 1.5) sndc('fall', 380, 0.16, 0.35);
      if (fall > 0.6) {
        const fx = Math.floor(p.x), fy = Math.floor(p.y - 0.05), fz = Math.floor(p.z), fid = getBlock(fx, fy, fz);
        if (B[fid]?.farmland) { setBlock(fx, fy, fz, BL.dirt); const up = getBlock(fx, fy + 1, fz); if (up && B[up].crop) setBlock(fx, fy + 1, fz, 0); }
      }
    }
    player.fallStart = null;
    stepDist += Math.hypot(p.x - ox, p.z - oz);
    if (stepDist > (player.sprint ? 2.0 : player.sneak ? 1.15 : 1.6)) { stepDist = 0; const gid = stepGround(p.x, p.y, p.z); if (gid) {
      const pud = typeof puddleAt === 'function' && Math.abs(p.y - Math.round(p.y)) < 0.05 ? puddleAt(p.x, Math.round(p.y) - 1, p.z) : 0;
      if (pud > 0.4) {   // stepping through a rain puddle: splash droplets + ring + wet slap instead of the dry step
        if (typeof spawnSplash === 'function') spawnSplash(p.x, Math.round(p.y), p.z, player.sprint ? 0.45 : 0.25);
        if (typeof AMBIENT !== 'undefined' && AMBIENT.splashSnd) AMBIENT.splashSnd(player.sneak ? 8 : 0);
      } else {
        footstep(gid, p.x, p.y, p.z, player.sneak ? 0.3 : player.sprint ? 1.15 : 0.85, 1);
        const sm = stepMat(gid);
        if ((sm === 'snow' || (sm === 'sand' && player.sprint)) && typeof smokePuff === 'function') smokePuff(p.x, p.y + 0.05, p.z, sm === 'snow' ? 0xf4f8ff : 0xd8c890, 0.12, 0.5, 1.6, new THREE.Vector3(-v.x * 0.04, 0.3, -v.z * 0.04));
      }
    } }
  }
  if (player.fly || player.inWater) player.fallStart = null;
  if (p.y < -40) { player.hurtCD = 0; hurtPlayer(20, undefined, undefined, 'fall'); if (creative) { p.y = heightAt(Math.floor(p.x), Math.floor(p.z)) + 2; v.set(0, 0, 0); } }

  // survival stats
  player.hurtCD -= dt; player.hurtFlash -= dt;
  if (!creative) {
    const moved = Math.hypot(p.x - ox, p.z - oz);
    player.exhaustion += moved * (player.sprint ? 0.1 : 0.01) + dt * 0.002;
    if (player.exhaustion >= 4) { player.exhaustion -= 4; if (player.saturation > 0) player.saturation = Math.max(0, player.saturation - 1); else player.hunger = Math.max(0, player.hunger - 1); hudDirty = true; }
    player.regenT += dt;
    if (player.hunger >= 18 && player.health < 20 && player.regenT > 3) { player.regenT = 0; player.health = Math.min(20, player.health + 1); player.exhaustion += 3; hudDirty = true; }
    if (player.hunger <= 0) { player.starveT += dt; if (player.starveT > 4) { player.starveT = 0; if (player.health > 1) { player.hurtCD = 0; hurtPlayer(1, undefined, undefined, 'starve'); } } }
    if (isWater(headId)) { player.air -= dt; if (player.air <= 0) { player.drownT += dt; if (player.drownT > 1) { player.drownT = 0; player.hurtCD = 0; hurtPlayer(2, undefined, undefined, 'drown'); } } }
    else if (player.air < 15) player.air = Math.min(15, player.air + dt * 5);
    { const bub = player.air < 15 ? Math.ceil(player.air / 1.5) : -1; if (bub !== lastBubbles) { lastBubbles = bub; hudDirty = true; } }
    if (inLava) { player.lavaT += dt; if (player.lavaT > 0.5) { player.lavaT = 0; player.hurtCD = 0; hurtPlayer(4, undefined, undefined, 'lava'); } }
    if (boxHits(p.x, p.y, p.z, PW + 0.05, PH, id => id === BL.cactus)) hurtPlayer(1, undefined, undefined, 'cactus');
  }
  { const ho = Math.max(0, player.hurtFlash * 2); if (hurtEl._o !== ho) { hurtEl._o = ho; hurtEl.style.opacity = ho; } }

  // mining / attacking / using
  actionCD -= dt; attackCD -= dt;
  const h = controls ? raycast() : null;
  highlight.visible = !!h && viewMode === 0;
  if (h) {                                                             // outline hugs the block's shape (slabs, fences, doors...)
    const sb = selectionBox(h.x, h.y, h.z, h.id);
    highlight.position.set(h.x + (sb[0] + sb[3]) / 2, h.y + (sb[1] + sb[4]) / 2, h.z + (sb[2] + sb[5]) / 2);
    highlight.scale.set(sb[3] - sb[0], sb[4] - sb[1], sb[5] - sb[2]);
  }
  if (controls && mouse.left) {
    if (mouse.leftPressed && attackCD <= 0) { if (attack()) { mine = null; mouse.leftPressed = false; } }
    mouse.leftPressed = false;
    if (h && attackCD < 0.3) {
      if (!mine || mine.x !== h.x || mine.y !== h.y || mine.z !== h.z) mine = { x: h.x, y: h.y, z: h.z, prog: 0, snd: 0 };
      if (creative) { if (actionCD <= 0) { breakBlock(h); actionCD = 0.2; mine = null; } }
      else {
        const bt = breakTime(h.id, held());
        if (bt >= 0) {
          mine.prog += bt === 0 ? 1 : dt / bt; mine.snd -= dt; swingT = Math.max(swingT, 0.5);
          if (mine.snd <= 0) { mine.snd = 0.25; sndc(SFX.block('dig', h.id), blockFreq(h.id), 0.05, 0.2, h.x + 0.5, h.y + 0.5, h.z + 0.5); if (Math.random() < 0.5) burst(h.x, h.y, h.z, h.id, 2); }
          if (mine.prog >= 1 && actionCD <= 0) { breakBlock(h); mine = null; actionCD = 0.05; }
        }
      }
    }
  } else mine = null;
  if (mine && h && !creative) {
    const sb = selectionBox(mine.x, mine.y, mine.z, h.id);
    crackMesh.visible = true; crackMesh.position.set(mine.x + (sb[0] + sb[3]) / 2, mine.y + (sb[1] + sb[4]) / 2, mine.z + (sb[2] + sb[5]) / 2);
    crackMesh.scale.set(sb[3] - sb[0], sb[4] - sb[1], sb[5] - sb[2]);
    setCrack(Math.min(9, Math.floor(mine.prog * 10)));
  }
  else crackMesh.visible = false;
  if (controls && mouse.right && actionCD <= 0) { useItem(); actionCD = 0.25; }
  updateBow(dt, controls);
  updateFishing(dt);
  mouse.rightPressed = false;
  updateHand(dt, Math.hypot(v.x, v.z) > 0.5);
  playerFx(dt, controls, inLava);
}

// ================= FEEL: camera, hand anims, held light, zoom, swim/step fx =================
let lastBubbles = -1, eating = null, eatDone = false, placeT = 0, swapT = 0, lastSel = -1, lastHeldId = -1;
const feel = { shake: 0, tiltZ: 0, tiltV: 0, dip: 0, dipV: 0, roll: 0, fov: 0, zoom: 0, zoomKey: false, breathe: 0, light: 0, wasWater: false, wasEyeWater: false, bubT: 0, dustT: 0, t: 0 };
function camShake(a) { feel.shake = Math.min(1.5, feel.shake + a); }
function camKick(n, fromX, fromZ) {
  camShake(Math.min(0.6, 0.1 + n * 0.05));
  let side = Math.random() < 0.5 ? -1 : 1;
  if (fromX !== undefined) { const dx = fromX - player.pos.x, dz = fromZ - player.pos.z; side = (Math.cos(player.yaw) * dx - Math.sin(player.yaw) * dz) > 0 ? -1 : 1; }
  feel.tiltV += side * (1.2 + Math.min(4, n) * 0.4);
}
function landDip(fall) { if (fall > 0.9 && !player.inWater) feel.dipV -= Math.min(2.2, 0.5 + fall * 0.18); }

// zoom (hold Z): smooth FOV + reduced sensitivity (counteracts main.js mouse look proportionally)
addEventListener('keydown', e => { if (e.code === 'KeyZ' && locked && !chatOpen && !screen) feel.zoomKey = true; });
addEventListener('keyup', e => { if (e.code === 'KeyZ') feel.zoomKey = false; });
addEventListener('blur', () => { feel.zoomKey = false; });
addEventListener('mousemove', e => {
  if (!locked || feel.zoom < 0.01 || screen || chatOpen) return;
  const give = feel.zoom * 0.7; // give back 70% of the rotation at full zoom
  player.yaw += e.movementX * 0.0022 * S.sens * give;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch + e.movementY * 0.0022 * S.sens * give));
});

function handAnimPre(dt) {
  const s = held(), id = s ? s.id : 0;
  if (sel !== lastSel || id !== lastHeldId) { if (lastSel !== -1 && (sel !== lastSel || (id && id !== lastHeldId))) swapT = 1; lastSel = sel; lastHeldId = id; }
  swapT = Math.max(0, swapT - dt * 5); placeT = Math.max(0, placeT - dt * 6);
}
function handAnimPost(k) {
  const m = handRoot;
  const sw = Math.sin(swapT * Math.PI * 0.5); // 1 -> lowered, eases up
  m.position.y -= sw * 0.45; m.rotation.x -= sw * 0.4;
  const pl = Math.sin(placeT * Math.PI);
  m.position.z -= pl * 0.12; m.position.y += pl * 0.04;
  if (eating) {
    const e = Math.min(1, eating.t * 4), bob = Math.abs(Math.sin(eating.t * 14)) * 0.05 * e;
    m.position.x += (-0.3) * e; m.position.y += 0.18 * e + bob; m.position.z += 0.1 * e;
    m.rotation.y += 0.6 * e; m.rotation.z -= 0.3 * e;
  }
  if (bowActive) { m.position.z += bowDraw * 0.07; m.position.x -= bowDraw * 0.04; m.rotation.y -= bowDraw * 0.12; }
  if (k === 'flat' && feel.zoom > 0.5) m.position.y -= (feel.zoom - 0.5) * 0.6;
}

const HELD_LIGHT = () => { const s = held(); if (!s || !isBlockId(s.id)) return 0; const b = B[s.id]; return b ? (b.light || 0) / 15 : 0; };
function finishEating(s, d) {
  player.hunger = Math.min(20, player.hunger + d.food); player.saturation = Math.min(player.hunger, player.saturation + d.food * 0.6);
  consumeHeld(); sndc('eat', 600, 0.25, 0.5); burstColor(player.pos.x - 0.5, player.pos.y + 1, player.pos.z - 0.5, tileAvg(d.tile), 6);
  if (s.id === ITN.rotten_flesh && Math.random() < 0.8) { player.hunger = Math.max(0, player.hunger - 2); chat('§aYou feel sick...'); }
  hudDirty = true;
}
function playerFx(dt, controls, inLava) {
  feel.t += dt;
  const p = player.pos, v = player.vel;
  // eating over 1.6s
  if (eating) {
    const s = held();
    eating.hold -= dt; eating.t += dt;
    if (!s || sel !== eating.slot || s.id !== eating.id || eating.hold <= 0 || player.hunger >= 20) eating = null;
    else {
      if (Math.floor(eating.t * 5) !== Math.floor((eating.t - dt) * 5)) {
        sndc('step_water', 500 + Math.random() * 300, 0.06, 0.25);
        const d = lookDir(), c = typeof tileAvg === 'function' ? tileAvg(itemDef(s.id).tile) : 0xaa7744;
        burstColor(camera.position.x + d.x * 0.5 - 0.5, camera.position.y - 0.25 - 0.5, camera.position.z + d.z * 0.5 - 0.5, c, 2);
      }
      if (eating.t >= 1.6) { eating = null; const d = itemDef(s.id); if (d && d.food && world.mode === 'survival') finishEating(s, d); swingT = 0; }
    }
  }
  // held light (fades)
  const target = HELD_LIGHT();
  feel.light += (target - feel.light) * Math.min(1, dt * 6);
  if (typeof chunkShared !== 'undefined' && chunkShared.uPlayerLight) {
    const u = chunkShared.uPlayerLight.value;
    if (u && u.set) u.set(p.x, p.y + EYE - 0.2, p.z, feel.light < 0.005 ? 0 : feel.light * (0.95 + 0.05 * Math.sin(feel.t * 11) * Math.sin(feel.t * 7.3)));
  }
  // water enter splash / bubbles
  const eyeWater = isWater(getBlock(Math.floor(p.x), Math.floor(p.y + EYE), Math.floor(p.z)));
  if (player.inWater && !feel.wasWater && v.y < -3 && typeof spawnSplash === 'function') spawnSplash(p.x, Math.floor(p.y + 0.9) + 0.9, p.z, Math.min(2, -v.y / 8));
  if (!player.inWater && feel.wasWater && v.y > 2 && typeof spawnSplash === 'function') spawnSplash(p.x, p.y, p.z, 0.3);
  feel.wasWater = player.inWater;
  if (eyeWater && typeof smokePuff === 'function' && (feel.bubT -= dt) <= 0) {
    feel.bubT = 0.25 + Math.random() * 0.5;
    const d = lookDir();
    for (let i = 0, n = 1 + (Math.random() * 3 | 0); i < n; i++)
      smokePuff(p.x + d.x * 0.4 + (Math.random() - 0.5) * 0.2, p.y + EYE - 0.15, p.z + d.z * 0.4 + (Math.random() - 0.5) * 0.2, 0xcfeaff, 0.06, 1.3, 1.3, new THREE.Vector3((Math.random() - 0.5) * 0.2, 1.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.2));
  }
  feel.wasEyeWater = eyeWater;
  // sprint dust
  if (player.onGround && player.sprint && Math.hypot(v.x, v.z) > 3 && (feel.dustT -= dt) <= 0 && typeof smokePuff === 'function') {
    feel.dustT = 0.07;
    const gid = getBlock(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z));
    if (gid && B[gid] && !B[gid].liquid) {
      const soft = [BL.sand, BL.dirt, BL.grass, BL.snow, BL.gravel].includes(gid);
      if (soft || Math.random() < 0.3) {
        const tl = B[gid].t ? B[gid].t[0] : null, c = tl != null && typeof tileAvg === 'function' ? tileAvg(tl) : 0x998877;
        smokePuff(p.x - v.x * 0.05 + (Math.random() - 0.5) * 0.4, p.y + 0.1, p.z - v.z * 0.05 + (Math.random() - 0.5) * 0.4, c, soft ? 0.22 : 0.15, 0.6, 2.2, new THREE.Vector3(-v.x * 0.08, 0.35, -v.z * 0.08));
        if (soft && Math.random() < 0.3 && typeof burst === 'function') burst(Math.floor(p.x), Math.floor(p.y - 1), Math.floor(p.z), gid, 1);
      }
    }
  }
}

// called by main.js tick() after it sets camera position/rotation/fov
function cameraFeel(dt) {
  if (!dt) return;
  const v = player.vel, first = viewMode === 0;
  // landing dip spring
  feel.dipV += (-feel.dip * 90 - feel.dipV * 14) * dt; feel.dip += feel.dipV * dt;
  // damage tilt spring
  feel.tiltV += (-feel.tiltZ * 120 - feel.tiltV * 12) * dt; feel.tiltZ += feel.tiltV * dt;
  feel.shake = Math.max(0, feel.shake - dt * 1.8);
  // strafe roll
  const right = Math.cos(player.yaw) * v.x - Math.sin(player.yaw) * v.z;
  const rollT = player.fly ? 0 : -right * (player.inWater ? 0.004 : 0.006);
  feel.roll += (rollT - feel.roll) * Math.min(1, dt * 8);
  // idle breathing (slower bob underwater)
  const still = Math.hypot(v.x, v.z) < 0.3;
  feel.breathe += ((still ? 1 : 0.3) - feel.breathe) * Math.min(1, dt * 2);
  const br = S.bob === false ? 0 : feel.breathe * (player.inWater ? 1.8 : 1);
  const wf = player.inWater ? 0.9 : 1.6;
  const sh = feel.shake * feel.shake;
  // step-up smoothing: the body snaps up onto slabs/stairs, the eye glides after it
  feel.step = (feel.step || 0) * Math.exp(-dt * 14); if (Math.abs(feel.step) < 1e-3) feel.step = 0;
  camera.position.y += feel.step;
  camera.position.y += feel.dip * 0.12 + Math.sin(feel.t * wf) * 0.008 * br + (Math.random() - 0.5) * sh * 0.12;
  camera.position.x += (Math.random() - 0.5) * sh * 0.1; camera.position.z += (Math.random() - 0.5) * sh * 0.1;
  if (first) {
    camera.rotation.z += feel.roll + feel.tiltZ * 0.05 + (Math.random() - 0.5) * sh * 0.04;
    camera.rotation.x += Math.sin(feel.t * wf * 0.5) * 0.003 * br + feel.dip * 0.03;
  }
  // FOV easing + zoom
  feel.zoom += ((feel.zoomKey && locked && !screen ? 1 : 0) - feel.zoom) * Math.min(1, dt * 10);
  const targetMul = (player.sprint ? 1.12 : 1) * (player.fly ? 1.05 : 1) * (player.inWater ? 0.94 : 1);
  if (!feel.fov) feel.fov = targetMul;
  feel.fov += (targetMul - feel.fov) * Math.min(1, dt * 7);
  camera.fov = S.fov * feel.fov * (1 - feel.zoom * 0.7);
  camera.updateProjectionMatrix();
}
