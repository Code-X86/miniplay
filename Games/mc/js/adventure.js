'use strict';
// ================= ENDERMEN, ENDER PEARLS, ELYTRA, TAMED WOLVES =================
// Loads after dragon.js so these items take the next free ids and none of the earlier ones move.
item('ender_pearl', 'Ender Pearl', { stack: 16 });
paint('ender_pearl', [
  '', '', '',
  '.....DDDDDD.....',
  '....DTTTTTTD....',
  '...DTWWTTTTTD...',
  '...DTWTTTTTTD...',
  '...DTTTKKTTTD...',
  '...DTTTKKTTTD...',
  '...DTTTTTTTTD...',
  '....DTTTTTTD....',
  '.....DDDDDD.....',
], { D: [8, 52, 48], T: [36, 150, 128], W: [186, 255, 236], K: [10, 34, 36] });
item('elytra', 'Elytra', { stack: 1, dur: 432, armor: { slot: 1, points: 0 } });
paint('elytra', [
  '', '',
  '..DD........DD..',
  '.DHHD......DHHD.',
  '.DHHHD....DHHHD.',
  '.DHLHHD..DHHLHD.',
  '.DHLHHHDDHHHLHD.',
  '.DHHLHHDDHHLHHD.',
  '..DHHLHDDHLHHD..',
  '..DHHHHD DHHHHD.',
  '...DHHD..DHHD...',
  '....DD....DD....',
], { D: [72, 66, 94], H: [146, 138, 178], L: [190, 184, 214] });
for (const key of ['ender_pearl', 'elytra']) IT[ITN[key]].tile = TILE[key];
atlasTex.needsUpdate = true;
shaped(['LSL', 'L.L'], { L: 'leather', S: 'string' }, 'elytra');

const ADVENTURE = (() => {
  // ---------- Endermen ----------
  const flat = color => { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 4, 4); return new THREE.CanvasTexture(c); };
  const black = flat('#0d0b12'), violet = flat('#e266ff'), collar = flat('#d3262e');
  const cube = (w, h, d, tex, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), entMat(tex)); m.position.set(x, y, z); parent.add(m); return m; };
  function buildEnderman() {
    const g = new THREE.Group(), L = {};
    L.head = new THREE.Group(); L.head.position.set(0, 2.5, 0); g.add(L.head);
    cube(0.5, 0.5, 0.5, black, 0, 0.2, 0, L.head);
    cube(0.15, 0.06, 0.02, violet, -0.13, 0.18, 0.26, L.head); cube(0.15, 0.06, 0.02, violet, 0.13, 0.18, 0.26, L.head);
    cube(0.46, 0.75, 0.24, black, 0, 2.08, 0, g);
    const limb = (x, y, h) => { const l = new THREE.Group(); l.position.set(x, y, 0); g.add(l); cube(0.11, h, 0.11, black, 0, -h / 2, 0, l); return l; };
    L.legL = limb(-0.12, 1.72, 1.72); L.legR = limb(0.12, 1.72, 1.72);
    L.armL = limb(-0.3, 2.42, 1.55); L.armR = limb(0.3, 2.42, 1.55);
    return { g, L };
  }
  MOBS.enderman = { n: 'Enderman', hp: 40, hw: 0.3, h: 2.9, speed: 3.4, hostile: false, neutral: true, dmg: 5, drops: () => [['ender_pearl', 1]], build: buildEnderman };
  MOB_XP.enderman = 5;

  function blink(m, cx, cz, reach) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * reach;
      const x = Math.floor(cx + Math.sin(a) * r), z = Math.floor(cz + Math.cos(a) * r);
      let y = Math.min(CH - 4, Math.floor(m.pos.y) + 6);
      while (y > 1 && !isSolid(getBlock(x, y - 1, z))) y--;
      if (y <= 1 || isWater(getBlock(x, y, z)) || boxHits(x + 0.5, y, z + 0.5, m.def.hw, m.def.h)) continue;
      burstColor(m.pos.x - 0.5, m.pos.y + 1, m.pos.z - 0.5, 0xb050ff, 14);
      m.pos.set(x + 0.5, y, z + 0.5); m.vel.set(0, 0, 0); m.fall = 0;
      sndc('teleport', 900, 0.12, 0.3, m.pos.x, m.pos.y, m.pos.z);
      return true;
    }
    return false;
  }

  function enderman(m, dt) {
    const dx = m.pos.x - camera.position.x, dy = m.pos.y + 2.7 - camera.position.y, dz = m.pos.z - camera.position.z;
    const d = Math.hypot(dx, dy, dz);
    if (world.mode === 'survival' && !player.dead && d < 30 && !(m.angry > 1)) {
      const look = lookDir();
      const along = look.x * dx + look.y * dy + look.z * dz;   // only a crosshair on its head counts
      if (along > 0 && Math.hypot(dx - look.x * along, dy - look.y * along, dz - look.z * along) < 0.45) { m.angry = 25; sndc('enderman_hurt', 140, 0.6, 0.6, m.pos.x, m.pos.y, m.pos.z); }
    }
    m.blinkT = (m.blinkT ?? 4) - dt;
    if (m.hp < (m.lastHp ?? m.hp) && Math.random() < 0.6) blink(m, m.pos.x, m.pos.z, 8);
    else if (m.angry > 0 && d > 9 && m.blinkT <= 0) { m.blinkT = 3; blink(m, player.pos.x, player.pos.z, 3); }
    m.lastHp = m.hp;
    for (const limb of [m.L.legL, m.L.legR, m.L.armL, m.L.armR]) limb.rotation.x *= 0.4;   // long limbs take short strides
  }

  let spawnWait = 6;
  function spawn(dt) {
    if ((spawnWait -= dt) > 0) return;
    spawnWait = 7;
    if (!gameRule('doMobSpawning') || world.mode !== 'survival' || world.difficulty === 'peaceful') return;
    if (currentDim === 1 || (!currentDim && dayLight > 0.35)) return;
    if (mobs.filter(m => m.type === 'enderman').length >= (currentDim === 2 ? 4 : 2) || Math.random() > (currentDim === 2 ? 0.8 : 0.35)) return;
    const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 18;
    const x = Math.floor(player.pos.x + Math.sin(a) * r), z = Math.floor(player.pos.z + Math.cos(a) * r);
    if (!chunks.has(ck(Math.floor(x / CS), Math.floor(z / CS)))) return;
    let y = Math.min(CH - 4, Math.floor(player.pos.y) + 12);
    while (y > 1 && !isSolid(getBlock(x, y - 1, z))) y--;
    if (y > 1 && !isWater(getBlock(x, y, z)) && !boxHits(x + 0.5, y, z + 0.5, 0.3, 2.9)) spawnMob('enderman', x + 0.5, y, z + 0.5);
  }

  // ---------- thrown ender pearls ----------
  const pearls = [];
  const pearlMat = new THREE.MeshBasicMaterial({ color: 0x35c0a4, fog: false });
  const pearlGeo = new THREE.SphereGeometry(0.14, 8, 6);
  function throwPearl() {
    const mesh = new THREE.Mesh(pearlGeo, pearlMat); mesh.position.copy(camera.position); scene.add(mesh);
    pearls.push({ mesh, vel: lookDir().multiplyScalar(26), age: 0 });
    if (world.mode === 'survival') consumeHeld();
    sndc('throw', 700, 0.1, 0.3);
  }
  function flyPearls(dt) {
    for (let i = pearls.length - 1; i >= 0; i--) {
      const e = pearls[i], p = e.mesh.position;
      e.age += dt; e.vel.y -= 20 * dt;
      let landed = false;
      for (let step = 0; step < 4 && !landed; step++) {
        const nx = p.x + e.vel.x * dt / 4, ny = p.y + e.vel.y * dt / 4, nz = p.z + e.vel.z * dt / 4;
        if (isSolid(getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz)))) landed = true;
        else p.set(nx, ny, nz);
      }
      if (landed) {
        let y = p.y - 0.1;
        for (let up = 0; up < 3 && boxHits(p.x, y, p.z, 0.3, 1.8); up++) y = Math.floor(y) + 1.001;
        if (!boxHits(p.x, y, p.z, 0.3, 1.8)) {
          player.pos.set(p.x, y, p.z); player.vel.set(0, 0, 0); player.fallStart = null;
          burstColor(p.x - 0.5, y + 0.5, p.z - 0.5, 0x40d0b0, 18);
          if (world.mode === 'survival') hurtPlayer(2.5, undefined, undefined, 'fall');
        }
      }
      if (landed || e.age > 8 || p.y < -10) { scene.remove(e.mesh); pearls.splice(i, 1); }
    }
  }

  // ---------- tamed wolves ----------
  // world.pets is the record; the live animal is rebuilt from it after loading or changing dimension.
  const pets = () => world.pets || (world.pets = []);
  const live = new Map();     // record -> mob
  let quarry = null;

  function dress(m) {
    m.def = Object.assign({}, MOBS.wolf, { speed: 6.2, tamed: true });
    if (m.L.head) cube(0.34, 0.07, 0.3, collar, 0, -0.19, -0.06, m.L.head);
    return m;
  }
  function tame(m) {
    dress(m); m.angry = 0; m.hp = 20;
    const rec = { x: m.pos.x, y: m.pos.y, z: m.pos.z, d: currentDim, hp: 20, sit: false };
    pets().push(rec); live.set(rec, m);
    burstColor(m.pos.x - 0.5, m.pos.y + 0.6, m.pos.z - 0.5, 0xff6f9a, 16);
    saveWorld();
  }

  function heel(rec, m) {
    m.angry = 0; m.panic = 0; m.fleeYaw = undefined; m.ai = 1;
    if (rec.sit) { m.wander = null; m.vel.x = m.vel.z = 0; return; }
    let foe = quarry && mobs.includes(quarry) && !quarry.def.tamed && quarry.pos.distanceTo(m.pos) < 20 ? quarry : null;
    if (!foe) for (const o of mobs) if (o.def.hostile && !o.dead && o.type !== 'creeper' && o.pos.distanceTo(player.pos) < 9) { foe = o; break; }
    const goal = foe ? foe.pos : player.pos;
    const d = Math.hypot(goal.x - m.pos.x, goal.z - m.pos.z);
    if (!foe && (d > 22 || Math.abs(player.pos.y - m.pos.y) > 12) && player.onGround) { m.pos.set(player.pos.x, player.pos.y + 0.2, player.pos.z); m.vel.set(0, 0, 0); m.fall = 0; return; }
    if (d > (foe ? 1.2 : 3)) m.wander = Math.atan2(goal.x - m.pos.x, goal.z - m.pos.z);
    else m.wander = null;
    m.biteT = (m.biteT || 0) - 1 / 60;
    if (foe && d < 1.8 && Math.abs(foe.pos.y - m.pos.y) < 2 && m.biteT <= 0) { m.biteT = 0.9; damageMob(foe, 4, m.pos.x, m.pos.z, false); }
  }

  function keepPets() {
    const list = pets();
    for (let i = list.length - 1; i >= 0; i--) {
      const rec = list[i];
      if (rec.d !== currentDim && !rec.sit) { rec.d = currentDim; rec.x = player.pos.x; rec.y = player.pos.y; rec.z = player.pos.z; live.delete(rec); }
      let m = live.get(rec);
      if (m && m.dead) { live.delete(rec); list.splice(i, 1); chat('§7Your wolf has died.'); continue; }
      if (m && !mobs.includes(m)) { live.delete(rec); m = null; }
      if (!m) {
        if (rec.d !== currentDim) continue;
        const c = chunks.get(ck(Math.floor(rec.x / CS), Math.floor(rec.z / CS)));
        if (!c || !c.meshed || Math.hypot(rec.x - player.pos.x, rec.z - player.pos.z) > 80) continue;
        m = dress(spawnMob('wolf', rec.x, rec.y + 0.1, rec.z)); m.hp = rec.hp; live.set(rec, m);
      }
      heel(rec, m);
      rec.x = +m.pos.x.toFixed(2); rec.y = +m.pos.y.toFixed(2); rec.z = +m.pos.z.toFixed(2); rec.hp = m.hp;
    }
  }

  const baseInteract = mobInteract;
  mobInteract = function (m, s, d) {
    if (m && m.type === 'wolf' && !m.dead && !m.baby) {
      if (m.def.tamed) {
        const rec = [...live].find(([, mob]) => mob === m)?.[0];
        if (rec) { rec.sit = !rec.sit; chat(rec.sit ? '§7Your wolf sits and waits.' : '§7Your wolf follows you.'); return true; }
      } else if (s && itemDef(s.id).key === 'bone' && !(m.angry > 0)) {
        if (world.mode === 'survival') consumeHeld();
        if (Math.random() < 0.4) { tame(m); chat('§aThe wolf is now your friend. Use it to make it sit or follow.'); }
        else burstColor(m.pos.x - 0.5, m.pos.y + 0.8, m.pos.z - 0.5, 0x888888, 6);
        return true;
      }
    }
    return baseInteract(m, s, d);
  };
  const baseDamage = damageMob;
  damageMob = function (m, amt, fromX, fromZ, byPlayer) {
    if (byPlayer && !m.def.tamed) quarry = m;
    baseDamage(m, amt, fromX, fromZ, byPlayer);
  };

  // ---------- gliding ----------
  let glide = null;           // {speed, pos}
  let jumpHeld = false;
  const wings = () => inv.armor[1] && inv.armor[1].id === ITN.elytra ? inv.armor[1] : null;

  const basePlayer = updatePlayer;
  updatePlayer = function (dt, controls) {
    const jump = !!(controls && keys.Space);
    const pressed = jump && !jumpHeld; jumpHeld = jump;
    if (!glide && pressed && wings() && !player.onGround && !player.fly && !player.inWater && player.vel.y < -1) {
      glide = { speed: Math.max(9, Math.hypot(player.vel.x, player.vel.z) + 4), wear: 0 };
      sndc('equip', 500, 0.35, 0.4);
    }
    const from = glide ? player.pos.clone() : null;
    basePlayer(dt, controls);
    if (!glide) return;
    if (!wings() || player.dead || player.fly) { glide = null; return; }
    player.pos.copy(from);    // the glide replaces ordinary falling
    const look = lookDir();
    glide.speed += (-look.y * 17 - glide.speed * 0.12) * dt;
    glide.speed = Math.max(4, Math.min(38, glide.speed));
    const sink = Math.max(0.8, 5 - glide.speed * 0.2);   // too slow and you drop
    const vx = look.x * glide.speed, vy = look.y * glide.speed - sink, vz = look.z * glide.speed;
    const hitX = moveBox(player.pos, 0.3, 1.8, 'x', vx * dt), hitZ = moveBox(player.pos, 0.3, 1.8, 'z', vz * dt);
    const hitY = moveBox(player.pos, 0.3, 1.8, 'y', vy * dt);
    player.vel.set(vx, vy, vz); player.fallStart = null; player.onGround = false;
    if ((glide.wear += dt) > 1) { glide.wear = 0; const s = wings(); if (world.mode === 'survival' && --s.dur <= 0) { inv.armor[1] = null; chat('§7Your Elytra broke!'); } hudDirty = true; }
    const wet = isWater(getBlock(Math.floor(player.pos.x), Math.floor(player.pos.y + 0.4), Math.floor(player.pos.z)));
    if (hitX || hitY || hitZ || wet) {
      if ((hitX || hitZ) && glide.speed > 17 && world.mode === 'survival') hurtPlayer((glide.speed - 15) * 0.5, undefined, undefined, 'fall');
      player.onGround = hitY && vy < 0;
      player.vel.set(vx * 0.25, 0, vz * 0.25);
      glide = null;
    }
  };

  const baseUse = useItem;
  useItem = function () {
    const s = held();
    if (s && s.id === ITN.ender_pearl) { swingT = 1; throwPearl(); return; }
    baseUse();
  };
  const baseMobs = updateMobs;
  updateMobs = function (dt) {
    baseMobs(dt);
    for (const m of mobs) if (m.type === 'enderman') enderman(m, dt);
    keepPets();
    flyPearls(dt);
    spawn(dt);
  };
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () {
    for (const e of pearls) scene.remove(e.mesh);
    pearls.length = 0; live.clear(); quarry = null; glide = null;
    baseClear();
  };

  return { tame, pets, gliding: () => !!glide, throwPearl, blink };
})();
