'use strict';
const VILLAGER_NAMES = ['Bram', 'Odile', 'Tomas', 'Wren', 'Hilde', 'Aldo', 'Maren', 'Pip', 'Garrick', 'Ysolde', 'Fenn', 'Rosa'];
// distance-attenuated mob voices (snd = filtered noise burst); multi-step calls via timeouts
function mobVoice(m, dist) {
  const v = Math.max(0, 1 - dist / 20) * (m.baby ? 0.8 : 1); if (v <= 0.02 || typeof snd !== 'function') return;
  const seq = { pig: [[500, 0.09, 0.25], [420, 0.08, 0.2, 110]], cow: [[220, 0.5, 0.35], [180, 0.4, 0.25, 350]], sheep: [[900, 0.12, 0.2], [850, 0.12, 0.2, 130], [800, 0.15, 0.18, 260]],
    zombie: [[160, 0.6, 0.35], [120, 0.5, 0.3, 450]], skeleton: [[3000, 0.04, 0.15], [2600, 0.04, 0.15, 90], [2800, 0.04, 0.15, 180]], chicken: [[2200, 0.05, 0.15], [2000, 0.06, 0.15, 90]],
    wolf: m.angry ? [[300, 0.3, 0.35]] : [[1300, 0.12, 0.2], [1100, 0.12, 0.15, 150]], fox: [[1800, 0.1, 0.18]], villager: [[350, 0.18, 0.25], [450, 0.15, 0.2, 170]], squid: [[140, 0.3, 0.12]] }[m.type];
  if (!seq) return;
  const pf = m.baby ? 1.5 : 1;
  for (const [f, d, vol, del] of seq) { const go = () => { if (typeof playing !== 'undefined' && !playing) return; if (del && !mobs.includes(m)) return; snd(f * pf, d, vol * v); }; if (del) setTimeout(go, del); else go(); }
}
function blockAt(x, y, z) { return getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); }

// ================= MOB DEFINITIONS =================
const MOBS = {
  pig: { n: 'Pig', hp: 10, hw: 0.45, h: 0.9, speed: 1.6, hostile: false, drops: () => [['porkchop', 1 + (Math.random() * 3 | 0)]], build: buildPig },
  cow: { n: 'Cow', hp: 10, hw: 0.45, h: 1.3, speed: 1.5, hostile: false, drops: () => [['beef', 1 + (Math.random() * 3 | 0)], ['leather', Math.random() * 3 | 0]], build: buildCow },
  sheep: { n: 'Sheep', hp: 8, hw: 0.45, h: 1.2, speed: 1.5, hostile: false, drops: () => [['wool', 1]], build: buildSheep },
  zombie: { n: 'Zombie', hp: 20, hw: 0.3, h: 1.9, speed: 2.4, hostile: true, dmg: 3, burns: true, drops: () => [['rotten_flesh', Math.random() * 3 | 0]], build: () => humanoid({ head: 'zombie_skin', face: 'zombie_face', body: 'zombie_shirt', legs: 'zombie_pants', arms: 'zombie_skin' }) },
  skeleton: { n: 'Skeleton', hp: 20, hw: 0.3, h: 1.9, speed: 2.5, hostile: true, ranged: true, dmg: 3, burns: true, drops: () => [['bone', Math.random() * 3 | 0], ['arrow', Math.random() * 3 | 0]], build: () => humanoid({ head: 'bone', face: 'skel_face', body: 'bone', legs: 'bone', arms: 'bone' }) },
  creeper: { n: 'Creeper', hp: 20, hw: 0.3, h: 1.6, speed: 2.2, hostile: true, creeper: true, drops: () => [['gunpowder', Math.random() * 3 | 0]],
    build: buildCreeper },
  chicken: { n: 'Chicken', hp: 4, hw: 0.2, h: 0.7, speed: 1.4, hostile: false, flutter: true, drops: () => [['string', Math.random() * 2 | 0]], build: buildChicken },
  wolf: { n: 'Wolf', hp: 8, hw: 0.3, h: 0.85, speed: 2.6, hostile: false, neutral: true, pack: true, dmg: 2, drops: () => [['bone', Math.random() * 2 | 0]], build: () => buildCanine('wolf', 'wolf_face', 0.85, 'wolf') },
  fox: { n: 'Fox', hp: 10, hw: 0.28, h: 0.7, speed: 2.4, hostile: false, shy: true, drops: () => [['leather', Math.random() * 2 | 0]], build: () => buildCanine('fox', 'fox_face', 0.68, 'fox_tail', true) },
  rabbit: { n: 'Rabbit', hp: 3, hw: 0.2, h: 0.5, speed: 2.2, hostile: false, hop: true, shy: true, drops: () => [['leather', Math.random() < 0.4 ? 1 : 0]], build: buildRabbit },
  fish: { n: 'Fish', hp: 3, hw: 0.15, h: 0.3, speed: 2.2, hostile: false, aquatic: true, school: true, drops: () => [['porkchop', Math.random() < 0.5 ? 1 : 0]], build: buildFish },
  squid: { n: 'Squid', hp: 10, hw: 0.4, h: 0.95, speed: 1.6, hostile: false, aquatic: true, drops: () => [['string', 1 + (Math.random() * 2 | 0)]], build: buildSquid },
  villager: { n: 'Villager', hp: 20, hw: 0.3, h: 1.95, speed: 1.3, hostile: false, npc: true, drops: () => [['apple', Math.random() < 0.3 ? 1 : 0]], build: buildVillager },
};
const mobs = [];
function spawnMob(type, x, y, z, opts) {
  const def = MOBS[type]; if (!def) return null;
  const { g, L } = def.build();
  g.traverse(o => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(cloneMat) : cloneMat(o.material); });
  scene.add(g);
  const m = { type, def, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), yaw: Math.random() * 6.28, hp: def.hp, g, L, onGround: false, walk: 0,
    ai: 0, target: null, hurt: 0, attackCD: 0, fuse: 0, wander: null, fall: 0,
    blob: makeBlob(def.hw * 1.35 + 0.1), t: Math.random() * 10, squash: 0, headYaw: 0, headPitch: 0, graze: 0, wasWater: false };
  m.blob.userData.owner = m; mobs.push(m);
  m.voiceT = 4 + Math.random() * 12;
  if (opts && opts.baby && !def.hostile && !def.npc && !def.aquatic) {
    m.baby = true; m.scl = 0.5; m.hp = Math.ceil(def.hp / 2); m.growT = 240 + Math.random() * 120;
    if (L.head) L.head.scale.setScalar(1.45); // big-headed babies
  }
  if (def.npc) {
    m.name = VILLAGER_NAMES[Math.random() * VILLAGER_NAMES.length | 0];
    m.tag = nameTag(m.name); m.tag.position.y = def.h + 0.35; g.add(m.tag);
  }
  if (def.aquatic) { m.swim = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)); m.dry = 0; }
  return m;
}
function removeMob(m) {
  scene.remove(m.g);
  m.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const mt of [].concat(o.material)) { if (o.isSprite && mt.map) mt.map.dispose(); mt.dispose(); } });
  killBlob(m.blob); m.blob = null;
  const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1);
  const j = dyingMobs.indexOf(m); if (j >= 0) dyingMobs.splice(j, 1);
}
const dyingMobs = [];
function updateDying(dt) {
  for (const m of [...dyingMobs]) {
    m.deathT += dt;
    const t = m.deathT, tip = Math.min(1, t / 0.4), e = 1 - (1 - tip) * (1 - tip) * (1 - tip);
    m.g.rotation.set(0, m.yaw, e * Math.PI / 2 * m.fallDir);
    m.g.position.set(m.pos.x, m.pos.y + Math.sin(tip * Math.PI) * 0.15, m.pos.z);
    const op = t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) / 0.3);
    const [s, b] = entLight(m.pos.x, m.pos.y + 0.5, m.pos.z);
    setEntLight(m.g, s, b, 1, 0, op);
    placeBlob(m.blob, m.pos.x, m.pos.y, m.pos.z, true, op);
    if (t > 1.05) {
      const h = m.def.h;
      for (let i = 0; i < 10; i++) smokePuff(m.pos.x + (Math.random() - 0.5) * m.def.hw * 3, m.pos.y + Math.random() * h * 0.5, m.pos.z + (Math.random() - 0.5) * m.def.hw * 3, 0xeeeeee, 0.35 + Math.random() * 0.3, 0.6 + Math.random() * 0.4, 1.2);
      removeMob(m);
    }
  }
}
function lightAt(x, y, z) {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  const s = skyAt(bx, by, bz) * dayLight;
  const c = chunks.get(ck(bx >> 4, bz >> 4));
  const bl = c ? blockLight(x, y, z, nearbyLights(c.cx, c.cz)) : 0;
  return Math.max(0.08, s, bl);
}
function setModelLight(g, l, hurt) { // legacy API: single light level
  setEntLight(g, l, 0, hurt === true ? 1 : +hurt || 0);
}
function damageMob(m, amt, fromX, fromZ, byPlayer) {
  if (m.dead || m.hurt > 0.35) return;
  m.hp -= amt; m.hurt = 0.5;
  const dx = m.pos.x - fromX, dz = m.pos.z - fromZ, d = Math.hypot(dx, dz) || 1;
  m.vel.x += dx / d * 6; m.vel.z += dz / d * 6; m.vel.y = 5;
  const far = Math.hypot(dx, dz) > 0.01;
  if (m.def.neutral && far && !m.baby) {
    m.angry = 30;
    for (const o of mobs) if (o.type === m.type && o !== m && !o.baby && o.pos.distanceTo(m.pos) < 14) o.angry = 30; // the pack joins in
  } else if (!m.def.hostile) {
    m.panic = 5; if (far) { m.fleeYaw = Math.atan2(dx, dz); }
    for (const o of mobs) if (o.type === m.type && o !== m && !o.def.neutral && o.pos.distanceTo(m.pos) < 8) { o.panic = 3.5; if (far) o.fleeYaw = Math.atan2(o.pos.x - fromX, o.pos.z - fromZ); }
  }
  if (byPlayer) m.target = true;
  snd(m.def.hostile ? 250 : 500, 0.15, 0.4);
  if (m.hp <= 0) {
    for (const [key, n] of m.def.drops()) if (n > 0) dropItem(stack(itemId(key), n), m.pos.x, m.pos.y + 0.5, m.pos.z, true);
    m.dead = true; m.deathT = 0; m.fallDir = Math.random() < 0.5 ? -1 : 1;
    const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1);
    dyingMobs.push(m);
  }
}
// everyone mobs can see / chase: the local player plus (on the LAN world authority) every remote player
const _zeroV = new THREE.Vector3();
function mobPlayers() {
  const L = [{ id: 0, pos: player.pos, vel: player.vel || _zeroV, dead: !!player.dead, heldId: (typeof held === 'function' && held()?.id) || 0 }];
  if (typeof NET !== 'undefined' && NET.connected && NET.authority) for (const [id, r] of NET.remote) if (r.has) L.push({ id, pos: r.pos, vel: r.vel || _zeroV, dead: !!r.dead, heldId: r.heldId | 0 });
  return L;
}
function nearestPlayer(L, p) {
  let best = L[0], bd = Infinity;
  for (const t of L) { const d = (t.pos.x - p.x) ** 2 + (t.pos.y - p.y) ** 2 + (t.pos.z - p.z) ** 2 + (t.dead ? 1e6 : 0); if (d < bd) { bd = d; best = t; } }
  return best;
}
// hurt the local player or (multiplayer authority) send the hit to a remote one
function hurtTarget(tgt, n, fromX, fromZ, src) {
  if (!tgt.id) hurtPlayer(n, fromX, fromZ, src);
  else if (typeof NET !== 'undefined' && NET.hurtRemote) NET.hurtRemote(tgt.id, n, fromX, fromZ, src);
}
// follower side of LAN play: proxies of the authority's mobs glide to the latest snapshot
function netMobStep(m, dt) {
  const p = m.pos, nt = m.nt; if (!nt) return;
  const ox = p.x, oy = p.y, oz = p.z;
  if (Math.hypot(nt.x - p.x, nt.y - p.y, nt.z - p.z) > 8) p.set(nt.x, nt.y, nt.z);
  else { const k = Math.min(1, dt * 10); p.x += (nt.x - p.x) * k; p.y += (nt.y - p.y) * k; p.z += (nt.z - p.z) * k; }
  const id = Math.max(dt, 1e-3);
  m.vel.set((p.x - ox) / id, (p.y - oy) / id, (p.z - oz) / id);
  const wasGround = m.onGround; m.onGround = Math.abs(nt.y - p.y) < 0.05 && Math.abs(m.vel.y) < 0.6;
  if (m.onGround && !wasGround && m.fallV < -5) m.squash = Math.min(0.22, -m.fallV * 0.016);
  m.fallV = m.vel.y;
  let dy = nt.yaw - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); m.yaw += dy * Math.min(1, dt * 12);
}
function updateMobs(dt) {
  const PL = mobPlayers();
  RSTATS.mobAnim = RSTATS.mobSkip = 0;
  // reverse index loop avoids the per-frame [...mobs] copy. A creeper's explode() can remove several mobs below i, so
  // re-check the slot each step instead of assuming i is still in range.
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i]; if (!m) continue;
    const def = m.def, p = m.pos;
    const tgt = m.remote ? PL[0] : nearestPlayer(PL, p), pp = tgt.pos;
    const dx = pp.x - p.x, dz = pp.z - p.z, dy = pp.y - p.y, dist = Math.hypot(dx, dz, dy);
    if (!m.remote && (dist > 100 || (dist > 40 && def.hostile && Math.random() < dt / 30))) { removeMob(m); continue; } // far away: despawn (also when their chunk is unloaded)
    const c = chunks.get(ck(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4));
    if (!c || !c.meshed) { m.g.visible = false; if (m.blob) m.blob.visible = false; continue; }
    m.g.visible = true;
    m.hurt = Math.max(0, m.hurt - dt); m.attackCD -= dt; m.ai -= dt;
    if ((m.voiceT -= dt) <= 0) { m.voiceT = 6 + Math.random() * 14; if (!(def.npc && dayLight < 0.35)) mobVoice(m, dist); }
    if (m.remote) netMobStep(m, dt);
    else if (m.baby && (m.growT -= dt) <= 0) { m.baby = false; m.scl = 1; if (m.L.head) m.L.head.scale.setScalar(1); }
    if (def.aquatic) { updateAquatic(m, dt, dist, dx, dy, dz); continue; }
    let chase = false;
    if (!m.remote) {
    if (m.angry > 0) m.angry -= dt;
    let wantX = 0, wantZ = 0, speed = def.speed;
    chase = (def.hostile || m.angry > 0) && !tgt.dead && world.mode === 'survival' && dist < 18;
    if (chase) {
      m.yaw = Math.atan2(dx, dz);
      if (def.ranged && dist < 7) speed = 0;
      wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw);
      if (def.creeper && dist < 3) { speed = 0; m.fuse += dt; if (m.fuse > 1.5) { const cx = p.x, cy = p.y, cz = p.z; removeMob(m); explode(Math.floor(cx), Math.floor(cy), Math.floor(cz), 3); continue; } }
      else if (def.creeper) m.fuse = Math.max(0, m.fuse - dt);
      if (!def.creeper && !def.ranged && dist < 1.5 && m.attackCD <= 0) { m.attackCD = 1; hurtTarget(tgt, def.dmg, p.x, p.z, def.n); m.swing = 0.4; }
      if (def.ranged && dist < 16 && m.attackCD <= 0) { m.attackCD = 2; shootArrow(m, pp); }
    } else {
      const lured = !def.npc && !def.neutral && tgt.heldId === itemId('apple') && dist < 10 && !tgt.dead;
      if (!(m.panic > 0) && def.shy && dist < 4.5 && !lured && (Math.hypot(tgt.vel.x, tgt.vel.z) > 0.5 || dist < 2.5)) { m.panic = 1.5; m.fleeYaw = Math.atan2(-dx, -dz); }
      if (m.panic > 0) {
        m.panic -= dt; speed *= 2;
        if (m.fleeYaw !== undefined && m.panic > 0.5) { m.yaw = m.fleeYaw + Math.sin(m.t * 3) * 0.5; } // run away from the attacker, zig-zagging
        else if (m.ai <= 0) { m.yaw = Math.random() * 6.28; m.ai = 1; }
        wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw);
        if (m.panic <= 0) m.fleeYaw = undefined;
      } else if (lured) { // follow the player holding food, stop at arm's length
        const ty = Math.atan2(dx, dz); m.yaw += Math.atan2(Math.sin(ty - m.yaw), Math.cos(ty - m.yaw)) * Math.min(1, dt * 6);
        if (Math.hypot(dx, dz) > 2.2) { wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= 0.9; }
      } else if (def.npc && dayLight < 0.35) { /* villagers stand still at night */ }
      else {
        if (m.ai <= 0) {
          m.ai = 2 + Math.random() * 5; m.wander = Math.random() < 0.55 ? Math.random() * 6.28 : null;
          // herding: drift back towards the group's centre when straying
          let cx = 0, cz = 0, n = 0;
          for (const o of mobs) if (o !== m && o.type === m.type) { const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < 16) { cx += o.pos.x; cz += o.pos.z; n++; } }
          if (n && m.wander !== null && Math.hypot(cx / n - p.x, cz / n - p.z) > 4) m.wander = Math.atan2(cx / n - p.x, cz / n - p.z) + (Math.random() - 0.5) * 0.8;
          if (m.baby && Math.random() < 0.7) { const mom = mobs.find(o => o.type === m.type && !o.baby && o.pos.distanceTo(p) < 12); if (mom) m.wander = Math.atan2(mom.pos.x - p.x, mom.pos.z - p.z); }
        }
        if (m.wander !== null) { m.yaw += Math.atan2(Math.sin(m.wander - m.yaw), Math.cos(m.wander - m.yaw)) * Math.min(1, dt * 4); wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= 0.6; }
      }
    }
    // ledge / lava avoidance: look one step ahead, refuse drops > 3 and lava or fire (panicking animals still can)
    if ((wantX || wantZ) && m.onGround && !(m.panic > 0 && !def.hostile)) {
      const ax = p.x + wantX * (def.hw + 0.6), az = p.z + wantZ * (def.hw + 0.6);
      let drop = 0; while (drop < 4 && !isSolid(blockAt(ax, p.y - 0.5 - drop, az)) && !isWater(blockAt(ax, p.y - 0.5 - drop, az))) drop++;
      const danger = [blockAt(ax, p.y + 0.2, az), blockAt(ax, p.y - 0.5 - drop, az)].some(b => b === BL.lava || (BL.fire && b === BL.fire));
      if (drop >= 4 || danger) {
        if (chase) { const side = (m.sideStep = m.sideStep || (Math.random() < 0.5 ? 1 : -1)); const ny = m.yaw + side * Math.PI / 2; wantX = Math.sin(ny) * 0.6; wantZ = Math.cos(ny) * 0.6; }
        else { wantX = wantZ = 0; m.yaw += Math.PI * (0.5 + Math.random()); m.wander = m.yaw; m.ai = 1.5; }
        m.vel.x *= 0.5; m.vel.z *= 0.5;
      }
    }
    if (def.hop && m.onGround && (wantX || wantZ)) m.vel.y = 5.5; // rabbits bound along
    // physics
    const inWater = isWater(getBlock(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)));
    const acc = Math.min(1, dt * (m.onGround ? 10 : 2));
    m.vel.x += (wantX * speed - m.vel.x) * acc; m.vel.z += (wantZ * speed - m.vel.z) * acc;
    if (inWater && typeof waterFlowVec === 'function') { const fv = waterFlowVec(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)); m.vel.x += fv[0] * 14 * dt; m.vel.z += fv[1] * 14 * dt; }
    if (inWater) { m.vel.y = Math.min(m.vel.y + 18 * dt, 2); } else { m.vel.y -= 28 * dt; if (def.flutter && m.vel.y < -2.5) { m.vel.y = -2.5; m.fall = 0; } }
    const startY = p.y;
    if (inWater && !m.wasWater && m.vel.y < -3) spawnSplash(p.x, Math.floor(p.y + 0.3) + 0.9, p.z, Math.min(2, -m.vel.y / 6));
    m.wasWater = inWater;
    if (moveBox(p, def.hw, def.h, 'y', m.vel.y * dt)) { if (m.vel.y < 0) { if (!m.onGround && m.vel.y < -5) m.squash = Math.min(0.22, -m.vel.y * 0.016); m.onGround = true; if (m.fall > 3.5) damageMob(m, Math.floor(m.fall - 3), p.x, p.z); m.fall = 0; } m.vel.y = 0; } else { m.onGround = false; if (m.vel.y < 0) m.fall += startY - p.y; }
    // horizontal move with the player's <= 0.6 step-up (slabs, stair steps) when walking on the ground
    const moveH = (ax, amt) => {
      const sx = p.x, sy = p.y, sz = p.z;
      if (!moveBox(p, def.hw, def.h, ax, amt)) return false;
      if (!m.onGround || m.vel.y > 0.01 || inWater || def.fly) return true;
      const bx = p.x, by = p.y, bz = p.z;
      p.set(sx, sy, sz);
      if (moveBox(p, def.hw, def.h, 'y', 0.6)) { p.set(bx, by, bz); return true; }
      const blocked = moveBox(p, def.hw, def.h, ax, amt);
      moveBox(p, def.hw, def.h, 'y', -0.6);
      if (Math.abs(p[ax] - (ax === 'x' ? bx : bz)) < 1e-4 || p.y - sy < 1e-3 || boxHits(p.x, p.y, p.z, def.hw, def.h)) { p.set(bx, by, bz); return true; }
      return blocked;
    };
    const hx = moveH('x', m.vel.x * dt), hz = moveH('z', m.vel.z * dt);
    if ((hx || hz) && m.onGround && (wantX || wantZ)) {
      // only jump if the obstacle is one block high (headroom above it); otherwise turn to walk around it
      const fx = p.x + wantX * (def.hw + 0.4), fz = p.z + wantZ * (def.hw + 0.4);
      if (!isSolid(blockAt(fx, p.y + 1.2, fz)) && !isSolid(blockAt(fx, p.y + 1.2 + Math.min(def.h, 1.8), fz))) m.vel.y = 8.2;
      else if (!chase) { m.yaw += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2; m.wander = m.yaw; }
      else { const ny = m.yaw + Math.PI / 2 * (m.sideStep || 1); m.vel.x += Math.sin(ny) * 2; m.vel.z += Math.cos(ny) * 2; }
    }
    if (p.y < -20) { removeMob(m); continue; }
    if (getBlock(Math.floor(p.x), Math.floor(p.y + 0.2), Math.floor(p.z)) === BL.lava) damageMob(m, 4, p.x, p.z);
    // burn in daylight
    if (def.burns && dayLight > 0.7 && skyAt(Math.floor(p.x), Math.floor(p.y + 1.6), Math.floor(p.z)) && !inWater) { m.burnT = (m.burnT || 0) + dt; if (m.burnT > 1) { m.burnT = 0; m.hurt = 0; damageMob(m, 2, p.x, p.z); if (Math.random() < 0.8) burstColor(p.x - 0.5, p.y + 1, p.z - 0.5, 0xff8020, 4); } }
    } // !m.remote
    // animation: off-screen (and not right next to you) -> only keep the model where the mob is; no pose/light work
    if (m.swing > 0) m.swing -= dt;
    if (dist > 14 && typeof CULL !== 'undefined' && !CULL.sees(p.x, p.y + def.h * 0.5, p.z, Math.max(def.h, def.hw * 2) + 0.5)) {
      m.t += dt; m.g.position.copy(p); m.g.rotation.y = m.yaw; m.g.visible = false;   // keep it out of the render list entirely
      placeBlob(m.blob, p.x, p.y, p.z, true); RSTATS.mobSkip++; continue;
    }
    RSTATS.mobAnim++;
    const hs = Math.hypot(m.vel.x, m.vel.z);
    m.walk += hs * dt * 4;
    const sw = Math.sin(m.walk) * Math.min(1, hs / 1.5) * 0.8;
    const L = m.L;
    if (L.legs) { L.legs[0].rotation.x = sw; L.legs[3].rotation.x = sw; L.legs[1].rotation.x = -sw; L.legs[2].rotation.x = -sw; }
    if (L.legL) { L.legL.rotation.x = sw; L.legR.rotation.x = -sw; }
    if (L.armL) {
      if (m.type === 'zombie') { L.armL.rotation.x = L.armR.rotation.x = -Math.PI / 2 + Math.sin(m.walk * 0.5) * 0.1 - (m.swing > 0 ? Math.sin(m.swing * 8) * 0.4 : 0); }
      else if (m.type === 'skeleton') { L.armR.rotation.x = -Math.PI / 2; L.armL.rotation.x = -sw; }
      else { L.armL.rotation.x = -sw; L.armR.rotation.x = sw; }
    }
    m.t += dt;
    const idle = hs < 0.2;
    // head: look at the player when close (passive) or chasing; sheep graze when idle
    let hy = 0, hp = 0;
    if (L.head && m.remote) { const k = Math.min(1, dt * 8); m.headYaw += ((m.nhy || 0) - m.headYaw) * k; m.headPitch += ((m.nhp || 0) - m.headPitch) * k; L.head.rotation.y = m.headYaw; L.head.rotation.x = m.headPitch; }
    else if (L.head) {
      const lookD = Math.hypot(dx, dz);
      if (chase || (!def.hostile && dist < 7 && !m.panic)) {
        hy = Math.atan2(Math.sin(Math.atan2(dx, dz) - m.yaw), Math.cos(Math.atan2(dx, dz) - m.yaw));
        hy = Math.max(-1.1, Math.min(1.1, hy));
        hp = -Math.atan2(dy + 1.6 - def.h * 0.85, lookD) * 0.6;
      } else hy = Math.sin(m.t * 0.37) * 0.25 * (idle ? 1 : 0.3);
      if (m.type === 'sheep' || m.type === 'cow') {
        if (m.graze > 0) m.graze -= dt; else if (idle && !m.panic && m.wander === null && Math.random() < dt * 0.12) m.graze = 2 + Math.random() * 2;
        if (m.graze > 0) { hp = 0.95 + Math.sin(m.t * 9) * 0.06; hy = 0; }
      }
      const k = Math.min(1, dt * 8);
      m.headYaw += (hy - m.headYaw) * k; m.headPitch += (hp - m.headPitch) * k;
      L.head.rotation.y = m.headYaw; L.head.rotation.x = m.headPitch;
    }
    if (L.tail) {
      if (m.type === 'wolf') { L.tail.rotation.x = m.angry > 0 ? 1.3 : 0.6; L.tail.rotation.z = m.angry > 0 ? 0 : Math.sin(m.t * (dist < 6 ? 14 : 5)) * 0.5; }
      else if (m.type === 'fox') { L.tail.rotation.x = 0.9 + Math.sin(m.t * 1.1) * 0.08; L.tail.rotation.z = Math.sin(m.t * 2) * 0.2; }
      else { L.tail.rotation.x = 0.35 + Math.sin(m.t * 1.3) * 0.08; L.tail.rotation.z = Math.sin(m.t * (idle ? 3 : 9)) * (idle ? 0.25 : 0.4); }
    }
    if (L.wingL) { const fl = m.onGround ? Math.max(0, Math.sin(m.t * 3) - 0.95) * 8 : 0.6 + Math.sin(m.t * 40) * 0.6; L.wingL.rotation.z = -fl; L.wingR.rotation.z = fl; }
    if (def.npc && L.armL) { L.armL.rotation.x = L.armR.rotation.x = -0.75; L.armL.rotation.z = 0.35; L.armR.rotation.z = -0.35; }
    if (m.type === 'wolf' && L.head) { const want = m.angry > 0 ? 'm_wolf_angry' : 'm_wolf'; if (m.face !== want) { m.face = want; const t = skinAtlas(want).tex; L.head.traverse(o => { if (o.material && o.material.uniforms) o.material.uniforms.map.value = t; }); } }
    if (m.tag) m.tag.visible = dist < 16;
    if (L.armL && m.type === 'zombie' && idle) { L.armL.rotation.z = Math.sin(m.t * 1.7) * 0.05; L.armR.rotation.z = -Math.sin(m.t * 1.9) * 0.05; }
    // squash & stretch: landing squash (damped spring), idle breathing, stretch while rising
    m.squash *= Math.max(0, 1 - dt * 7);
    const breathe = Math.sin(m.t * 2.2) * 0.012 * (idle ? 1 : 0.3);
    const air = m.onGround ? 0 : Math.max(-0.06, Math.min(0.06, m.vel.y * 0.006));
    let sy = 1 - m.squash + breathe + air, sxz = 1 + m.squash * 0.6 - air * 0.5;
    // creeper: swell and pulse white while the fuse burns
    let white = 0;
    if (def.creeper && m.fuse > 0) {
      const f = Math.min(1, m.fuse / 1.5), pulse = 0.5 + 0.5 * Math.sin(m.fuse * (8 + f * 22));
      sxz *= 1 + f * 0.18 + pulse * f * 0.06; sy *= 1 + f * 0.08;
      white = pulse * (0.25 + f * 0.55);
    }
    const ks = m.scl || 1;
    m.g.position.copy(p); m.g.rotation.y = m.yaw; m.g.scale.set(sxz * ks, sy * ks, sxz * ks);
    const [ls, lb] = entLight(p.x, p.y + 1, p.z);
    setEntLight(m.g, ls, lb, Math.min(1, m.hurt / 0.3), white, 1, true);
    placeBlob(m.blob, p.x, p.y, p.z, true);
  }
  updateDying(dt);
  sweepBlobs(dt);
  updateArrows(dt);
}
// ---------- aquatic mobs (fish schools, squid) ----------
const _schAl = new THREE.Vector3(), _schCo = new THREE.Vector3(), _schSep = new THREE.Vector3(), _schAh = new THREE.Vector3(); // scratch (no per-fish allocations)
function updateAquatic(m, dt, dist, dx, dy, dz) {
  const def = m.def, p = m.pos, L = m.L;
  const wet = isWater(blockAt(p.x, p.y + def.h * 0.5, p.z));
  m.t += dt;
  if (m.remote) { /* position/yaw come from the authority's snapshots (netMobStep) */ }
  else if (wet) {
    m.dry = 0;
    if (m.ai <= 0) {
      m.ai = 1.5 + Math.random() * 3;
      m.swim.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).normalize();
    }
    if (m.panic > 0) { m.panic -= dt; if (dist > 0.1) m.swim.set(-dx, -dy * 0.3, -dz).normalize(); }
    if (def.school) { // boids-lite: align with & stay near schoolmates
      const al = _schAl.set(0, 0, 0), co = _schCo.set(0, 0, 0); let n = 0;
      for (const o of mobs) if (o !== m && o.type === m.type) { const d2 = o.pos.distanceToSquared(p); if (d2 < 25) { al.add(o.swim); co.add(o.pos); n++; if (d2 < 0.36 && d2 > 1e-6) m.swim.addScaledVector(_schSep.subVectors(p, o.pos).normalize(), dt * 3); if (n >= 8) break; } }
      if (n) { co.divideScalar(n).sub(p); m.swim.addScaledVector(al.divideScalar(n), dt * 1.5).addScaledVector(co, dt * 0.4).normalize(); }
    }
    // keep inside water: probe ahead, steer back if it's not water
    const ah = _schAh.copy(p).addScaledVector(m.swim, 1.2);
    if (!isWater(blockAt(ah.x, ah.y + def.h * 0.5, ah.z))) { m.swim.multiplyScalar(-1); m.swim.y = -Math.abs(m.swim.y) * 0.5; m.ai = 1; }
    let sp = def.speed * (m.panic > 0 ? 2.2 : 1);
    if (m.type === 'squid') { const ph = (m.t * 1.2) % 1; sp *= ph < 0.3 ? 2.2 : 0.25; } // jet pulses
    const k = Math.min(1, dt * 3);
    m.vel.x += (m.swim.x * sp - m.vel.x) * k; m.vel.y += (m.swim.y * sp - m.vel.y) * k; m.vel.z += (m.swim.z * sp - m.vel.z) * k;
  } else { // stranded: flop about and slowly suffocate
    m.vel.y -= 28 * dt; m.vel.x *= 0.9; m.vel.z *= 0.9;
    if (m.onGround && Math.random() < dt * 3) { m.vel.y = 4; m.vel.x = (Math.random() - 0.5) * 3; m.vel.z = (Math.random() - 0.5) * 3; }
    if ((m.dry += dt) > 2) { m.dry = 0.5; m.hurt = 0; damageMob(m, 1, p.x, p.z); if (m.dead) return; }
  }
  if (!m.remote) {
    if (moveBox(p, def.hw, def.h, 'y', m.vel.y * dt)) { m.onGround = m.vel.y < 0; m.vel.y = 0; } else m.onGround = false;
    if (moveBox(p, def.hw, def.h, 'x', m.vel.x * dt)) { m.vel.x = 0; m.swim.x *= -1; }
    if (moveBox(p, def.hw, def.h, 'z', m.vel.z * dt)) { m.vel.z = 0; m.swim.z *= -1; }
    if (p.y < -20) { removeMob(m); return; }
  }
  const hs = Math.hypot(m.vel.x, m.vel.z);
  if (hs > 0.1 && !m.remote) { const ty = Math.atan2(m.vel.x, m.vel.z); m.yaw += Math.atan2(Math.sin(ty - m.yaw), Math.cos(ty - m.yaw)) * Math.min(1, dt * 5); }
  if (m.type === 'fish') {
    if (L.tail) L.tail.rotation.y = Math.sin(m.t * (8 + hs * 6)) * 0.6;
    m.g.rotation.set(wet ? -Math.atan2(m.vel.y, hs + 0.01) * 0.7 : 0, m.yaw, wet ? 0 : Math.PI / 2, 'YXZ');
  } else {
    const ph = (m.t * 1.2) % 1, spread = ph < 0.3 ? 0.9 - ph * 2 : 0.3 + Math.sin(ph * Math.PI) * 0.5;
    for (const t of L.tent) { t.rotation.x = Math.cos(t.userData.a) * spread; t.rotation.z = -Math.sin(t.userData.a) * spread; }
    m.g.rotation.set(wet ? 0.3 + Math.sin(m.t * 0.7) * 0.15 : 0, m.yaw, 0, 'YXZ');
  }
  m.g.position.copy(p);
  const [ls, lb] = entLight(p.x, p.y + 0.5, p.z);
  setEntLight(m.g, ls, lb, Math.min(1, m.hurt / 0.3), 0, 1, true);
  placeBlob(m.blob, p.x, p.y, p.z, !wet);
}
// ---------- spawning ----------
let spawnTimer = 0;
function spawnTick(dt) {
  spawnTimer -= dt; if (spawnTimer > 0) return; spawnTimer = 0.6;
  if (!gameRule('doMobSpawning')) return;
  if (typeof NET !== 'undefined' && NET.follower) return; // LAN: only the world authority spawns (everyone else sees its mobs)
  const PL = mobPlayers().filter(t => !t.dead), pp = (PL[Math.random() * PL.length | 0] || { pos: player.pos }).pos; // spawn around a random player
  let passive = 0, hostile = 0, aquatic = 0, npcs = 0;
  for (const m of mobs) { const d = m.def; if (d.hostile) hostile++; else if (d.aquatic) aquatic++; if (d.npc) npcs++; else if (!d.hostile && !d.aquatic) passive++; }
  for (let tries = 0; tries < 3; tries++) {
    const a = Math.random() * 6.28, r = 24 + Math.random() * 30;
    const x = Math.floor(pp.x + Math.cos(a) * r), z = Math.floor(pp.z + Math.sin(a) * r);
    const c = chunks.get(ck(x >> 4, z >> 4)); if (!c || !c.meshed) continue;
    const top = c.hm[(z & 15) * CS + (x & 15)];
    // water spawn: fish schools and squid in water columns at least 3 deep
    if (aquatic < 12 && Math.random() < 0.35) {
      let wy = Math.max(top, SEA); while (wy > 1 && !isWaterSource(getBlock(x, wy, z)) && wy > top - 2) wy--;
      if (isWaterSource(getBlock(x, wy, z))) {
        let depth = 0; while (depth < 12 && isWaterSource(getBlock(x, wy - depth, z))) depth++;
        if (depth >= 3) {
          const my = wy - Math.floor(depth / 2);
          if (Math.random() < 0.3 && depth >= 4) spawnMob('squid', x + 0.5, my - 0.5, z + 0.5);
          else { const n = 3 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) spawnMob('fish', x + 0.2 + Math.random() * 0.6, my + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6); }
          return;
        }
      }
    }
    if (Math.random() < 0.5) {
      // surface spawn
      const ground = getBlock(x, top, z);
      if (getBlock(x, top + 1, z) || getBlock(x, top + 2, z)) continue;
      if ((ground === BL.grass || (BL.snow && ground === BL.snow)) && passive < 12 && dayLight > 0.5) {
        const b = typeof surface === 'function' ? surface(x, z).b : 'plains';
        if (npcs < 3 && ground === BL.grass && (b === 'plains' || b === 'meadow') && Math.random() < 0.12) {
          const n = 1 + (Math.random() * 2 | 0); for (let i = 0; i < n; i++) spawnMob('villager', x + 0.5 + i * 0.6, top + 1, z + 0.5); return;
        }
        let pool = ['pig', 'cow', 'sheep', 'chicken'];
        if (b === 'taiga') pool = ['wolf', 'wolf', 'fox', 'fox', 'rabbit', 'sheep'];
        else if (b === 'snow') pool = ['fox', 'rabbit', 'rabbit', 'wolf'];
        else if (b === 'forest' || b === 'birch_forest') pool = ['pig', 'cow', 'chicken', 'wolf', 'rabbit'];
        else if (b === 'plains' || b === 'meadow') pool = ['pig', 'cow', 'sheep', 'chicken', 'chicken', 'rabbit'];
        else if (ground !== BL.grass) continue;
        const t = pool[Math.random() * pool.length | 0];
        if (MOBS[t].hostile && world && world.difficulty === 'peaceful') continue;
        const n = t === 'wolf' ? 2 + (Math.random() * 3 | 0) : t === 'fox' ? 1 + (Math.random() * 2 | 0) : 1 + (Math.random() * 3 | 0);
        const babies = Math.random() < 0.3 && t !== 'wolf';
        for (let i = 0; i < n; i++) spawnMob(t, x + 0.5 + i * 0.3, top + 1, z + 0.5, { baby: babies && i > 0 && Math.random() < 0.6 });
        return;
      }
      if (dayLight < 0.35 && hostile < 14 && ground && B[ground].solid && world.mode === 'survival') {
        spawnMob(['zombie', 'zombie', 'skeleton', 'creeper'][Math.random() * 4 | 0], x + 0.5, top + 1, z + 0.5); return;
      }
    } else if (hostile < 14 && world.mode === 'survival' && top > 8) {
      // cave spawn in darkness
      const y = 5 + Math.floor(Math.random() * (top - 8));
      if (getBlock(x, y, z) || getBlock(x, y + 1, z) || !isSolid(getBlock(x, y - 1, z))) continue;
      if (skyAt(x, y, z) || blockLight(x + 0.5, y + 0.5, z + 0.5, nearbyLights(c.cx, c.cz)) > 0.3) continue;
      if (PL.some(t => Math.hypot(x - t.pos.x, y - t.pos.y, z - t.pos.z) < 16)) continue;
      spawnMob(['zombie', 'skeleton', 'creeper'][Math.random() * 3 | 0], x + 0.5, y, z + 0.5); return;
    }
  }
}
// ---------- arrows ----------
const arrows = [];
const arrowGeo = new THREE.BoxGeometry(0.05, 0.05, 0.5), arrowMat = new THREE.MeshBasicMaterial({ color: 0x8a6a3a });
function shootArrow(m, at) {
  at = at || player.pos;
  const from = new THREE.Vector3(m.pos.x, m.pos.y + 1.5, m.pos.z);
  const to = new THREE.Vector3(at.x, at.y + 1.2, at.z);
  const d = to.clone().sub(from), dist = d.length();
  d.normalize(); const v = d.multiplyScalar(18); v.y += dist * 0.28;
  const mesh = new THREE.Mesh(arrowGeo, arrowMat); scene.add(mesh);
  const a = { pos: from, vel: v, mesh, life: 6, dmg: m.def.dmg, from: m.def.n };
  arrows.push(a);
  snd(1800, 0.08, 0.3);
  return a;
}
// visual-only arrow (the LAN authority shot it and decides the damage)
function ghostArrow(x, y, z, vx, vy, vz) {
  const mesh = new THREE.Mesh(arrowGeo, arrowMat); scene.add(mesh);
  arrows.push({ pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(vx, vy, vz), mesh, life: 6, dmg: 0, visual: true });
}
const _arrowAim = new THREE.Vector3();   // scratch: lookAt target without a per-arrow allocation every frame
function updateArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i];
    a.life -= dt;
    if (!a.stuck) {
      a.vel.y -= 16 * dt;
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos); a.mesh.lookAt(_arrowAim.copy(a.pos).add(a.vel));
      if (isSolid(getBlock(Math.floor(a.pos.x), Math.floor(a.pos.y), Math.floor(a.pos.z)))) a.stuck = true;
      if (!a.visual) {
        for (const t of mobPlayers()) {
          const pp = t.pos;
          if (!t.dead && Math.abs(a.pos.x - pp.x) < 0.4 && Math.abs(a.pos.z - pp.z) < 0.4 && a.pos.y > pp.y && a.pos.y < pp.y + 1.8) { hurtTarget(t, a.dmg, a.pos.x - a.vel.x, a.pos.z - a.vel.z, a.from); a.life = 0; break; }
        }
      } else { const pp = player.pos; if (Math.abs(a.pos.x - pp.x) < 0.4 && Math.abs(a.pos.z - pp.z) < 0.4 && a.pos.y > pp.y && a.pos.y < pp.y + 1.8) a.life = 0; }
    }
    if (a.life <= 0) { scene.remove(a.mesh); arrows.splice(i, 1); }
  }
}
function raycastMobs(o, dir, maxD) {
  let best = null, bt = maxD;
  for (const m of mobs) {
    const hw = m.def.hw + 0.1, min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.def.h, m.pos.z + hw];
    let t0 = 0, t1 = bt;
    const oa = [o.x, o.y, o.z], da = [dir.x, dir.y, dir.z];
    let hit = true;
    for (let k = 0; k < 3; k++) {
      const inv = 1 / (da[k] || 1e-9); let a = (min[k] - oa[k]) * inv, b = (max[k] - oa[k]) * inv;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; }
    }
    if (hit && t0 < bt) { bt = t0; best = m; }
  }
  return best ? { mob: best, t: bt } : null;
}

// ================= DROPPED ITEMS =================
const droppedItems = [], EMPTY_ITEMS = [];
function dropItem(st, x, y, z, burst, vel) {
  if (!st || st.count <= 0) return;
  // extruded voxel sprite / mini block (cached per id; cloned because pickup disposes the mesh geometry)
  const g = itemGeometry(st.id, 0.25);
  const mesh = new THREE.Mesh(g.geo.clone(), entMat(atlasTex, { alphaTest: 0.5, vc: true }));
  scene.add(mesh);
  const e = { stack: st, pos: new THREE.Vector3(x, y, z), vel: vel || new THREE.Vector3(burst ? (Math.random() - 0.5) * 3 : 0, burst ? 4 : 0, burst ? (Math.random() - 0.5) * 3 : 0), mesh, age: 0, pickupDelay: vel ? 1.5 : 0.4, spin: Math.random() * 6,
    blob: makeBlob(0.22), squash: 0, wasWater: false };
  e.blob.userData.owner = e; droppedItems.push(e);
  return e;
}
let dropMergeT = 0;
function updateDropped(dt) {
  const pp = player.pos, inst = !!S.instItems;
  const mergeScan = (dropMergeT -= dt) <= 0; if (mergeScan) dropMergeT = 0.5; // O(n^2) merge only twice a second
  for (let i = droppedItems.length - 1; i >= 0; i--) {
    const e = droppedItems[i], p = e.pos;
    e.age += dt; e.pickupDelay -= dt;
    const c = chunks.get(ck(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4));
    if (!c || !c.meshed) { if (e.age > 300) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); droppedItems.splice(i, 1); } continue; }
    const inWater = isWater(getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)));
    e.vel.y -= (inWater ? 4 : 20) * dt; if (inWater) e.vel.y = Math.max(e.vel.y, -1);
    if (inWater && !e.wasWater && e.vel.y < -4) spawnSplash(p.x, Math.floor(p.y) + 0.9, p.z, 0.4);
    e.wasWater = inWater;
    if (moveBox(p, 0.12, 0.25, 'y', e.vel.y * dt)) { if (e.vel.y < -3) e.squash = Math.min(0.3, -e.vel.y * 0.03); e.vel.y = 0; e.vel.x *= 0.6; e.vel.z *= 0.6; }
    if (moveBox(p, 0.12, 0.25, 'x', e.vel.x * dt)) e.vel.x = 0;
    if (moveBox(p, 0.12, 0.25, 'z', e.vel.z * dt)) e.vel.z = 0;
    e.vel.x *= 1 - dt * 2; e.vel.z *= 1 - dt * 2;
    // stuck inside a block: pop up
    if (boxHits(p.x, p.y, p.z, 0.1, 0.2)) p.y += dt * 4;
    // merge with nearby identical stacks
    if (mergeScan) for (let j = i - 1; j >= 0; j--) {
      const o = droppedItems[j];
      if (o.stack.id === e.stack.id && !e.stack.dur && !o.nid && !e.nid && o.pos.distanceToSquared(p) < 0.8 && o.stack.count + e.stack.count <= maxStack(e.stack.id)) {
        o.stack.count += e.stack.count; e.stack.count = 0; break;
      }
    }
    // magnet + pickup
    const dx = pp.x - p.x, dy = pp.y + 0.8 - p.y, dz = pp.z - p.z, d = Math.hypot(dx, dy, dz);
    if (e.pickupDelay <= 0 && !player.dead && d < 1.8 && e.stack.count > 0) {
      if (d < 0.9 && e.nid && typeof NET !== 'undefined' && NET.shared) { if (canAdd(e.stack.id)) NET.takeItem(e); } // LAN: the server hands it out once
      else if (d < 0.9) {
        const left = addItem(e.stack.id, e.stack.count, e.stack.dur);
        if (left < e.stack.count) snd(2400, 0.05, 0.2);
        e.stack.count = left;
      } else if (canAdd(e.stack.id)) { p.x += dx / d * dt * 8; p.y += dy / d * dt * 8; p.z += dz / d * dt * 8; }
    }
    if (e.stack.count <= 0 || e.age > 300 || p.y < -20) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); droppedItems.splice(i, 1); continue; }
    // smooth bob + spin, landing squash, periodic glint sweep, blink before despawn
    const bob = (Math.sin(e.age * 2.2 + e.spin) * 0.5 + 0.5) * 0.09;
    e.squash *= Math.max(0, 1 - dt * 9);
    e.mesh.position.set(p.x, p.y + 0.16 + bob, p.z);
    e.mesh.rotation.y = e.age * 1.4 + e.spin;
    e.mesh.rotation.z = Math.sin(e.age * 1.1 + e.spin) * 0.08;
    const sc0 = (e.stack.count > 1 ? 1.15 : 1) * Math.min(1, 0.4 + e.age * 4);
    e.mesh.scale.set(sc0 * (1 + e.squash * 0.5), sc0 * (1 - e.squash), sc0 * (1 + e.squash * 0.5));
    const gp = (e.age * 0.45 + e.spin * 0.1) % 1, glint = Math.pow(Math.max(0, 1 - Math.abs(gp - 0.5) * 12), 2) * 0.45;
    if (!(e.lightT > 0)) { const [ls, lb] = entLight(p.x, p.y + 0.3, p.z); e.mesh.material.uniforms.uL.value.set(ls, lb, 0); e.lightT = 0.25; } else e.lightT -= dt; // light lookup cached ~0.25s
    e.mesh.material.uniforms.uWhite.value = glint;
    e.instVis = e.age < 290 || Math.sin(e.age * 20) > 0;
    e.mesh.visible = e.instVis && !inst;
    placeBlob(e.blob, p.x, p.y, p.z, true, 0.8);
  }
  ITEM_INST.frame(inst ? droppedItems : EMPTY_ITEMS);
}
