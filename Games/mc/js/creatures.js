'use strict';
// ================= SPIDERS & IRON GOLEMS =================
// Spiders come out at night and climb walls. One iron golem guards each village: it fights monsters and only turns on
// the player if struck.
(() => {
  function pixelTexture(seed, paintPixel) {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = paintPixel(x, y, hash3(x, seed, y, 99)); g.fillRect(x, y, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  }
  const shade = (rgb, f) => 'rgb(' + rgb.map(v => Math.round(v * f)).join(',') + ')';
  const spiderHide = pixelTexture(1, (x, y, r) => shade([52, 42, 38], 0.75 + r * 0.5));
  const spiderFace = pixelTexture(2, (x, y, r) => (y >= 5 && y <= 7 && (x === 3 || x === 4 || x === 11 || x === 12)) || (y === 9 && (x === 6 || x === 9)) ? '#e0242c' : shade([44, 36, 32], 0.75 + r * 0.5));
  const iron = pixelTexture(3, (x, y, r) => r > 0.93 ? '#8d9a6a' : shade([205, 196, 186], 0.82 + r * 0.26));
  const golemFace = pixelTexture(4, (x, y, r) => y === 5 && x >= 2 && x <= 13 ? '#6d6258' : (y === 7 && (x === 4 || x === 11)) ? '#b2332a' : shade([205, 196, 186], 0.82 + r * 0.26));

  const box = (w, h, d, tex, face) => {
    const mat = entMat(tex);
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), face ? [mat, mat, mat, mat, entMat(face), mat] : mat);
  };
  const hinge = (mesh, px, py, pz, ox, oy) => { const g = new THREE.Group(); mesh.position.set(ox, oy, 0); g.add(mesh); g.position.set(px, py, pz); return g; };

  function buildSpider() {
    const g = new THREE.Group(), L = {};
    const abdomen = box(0.85, 0.55, 0.8, spiderHide); abdomen.position.set(0, 0.55, -0.45);
    const thorax = box(0.55, 0.42, 0.45, spiderHide); thorax.position.set(0, 0.5, 0.12);
    L.head = new THREE.Group(); L.head.add(box(0.5, 0.42, 0.4, spiderHide, spiderFace)); L.head.position.set(0, 0.52, 0.52);
    L.spiderLegs = [];
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
      const leg = hinge(box(0.85, 0.1, 0.1, spiderHide), side * 0.25, 0.55, 0.3 - i * 0.22, side * 0.4, 0);
      leg.rotation.set(0, side * (i - 1.5) * 0.32, side * -0.5);
      leg.userData = { side, i };
      L.spiderLegs.push(leg); g.add(leg);
    }
    g.add(abdomen, thorax, L.head);
    return { g, L };
  }
  function buildGolem() {
    const g = new THREE.Group(), L = {};
    L.head = new THREE.Group(); const head = box(0.6, 0.65, 0.55, iron, golemFace); head.position.y = 0.32; const nose = box(0.14, 0.3, 0.12, iron); nose.position.set(0, 0.16, 0.33); L.head.add(head, nose); L.head.position.set(0, 2.05, 0.08);
    const chest = box(1.15, 0.75, 0.65, iron); chest.position.y = 1.7;
    const waist = box(0.6, 0.45, 0.4, iron); waist.position.y = 1.12;
    L.legL = hinge(box(0.36, 0.95, 0.36, iron), -0.24, 0.95, 0, 0, -0.475);
    L.legR = hinge(box(0.36, 0.95, 0.36, iron), 0.24, 0.95, 0, 0, -0.475);
    L.armL = hinge(box(0.28, 1.65, 0.34, iron), -0.72, 2.02, 0, 0, -0.75);
    L.armR = hinge(box(0.28, 1.65, 0.34, iron), 0.72, 2.02, 0, 0, -0.75);
    g.add(L.head, chest, waist, L.legL, L.legR, L.armL, L.armR);
    return { g, L };
  }

  MOBS.spider = { n: 'Spider', hp: 16, hw: 0.45, h: 0.85, speed: 2.9, hostile: true, dmg: 2, drops: () => [['string', 1 + (Math.random() * 2 | 0)]], build: buildSpider };
  MOBS.iron_golem = { n: 'Iron Golem', hp: 80, hw: 0.6, h: 2.65, speed: 2.9, hostile: false, neutral: true, dmg: 7, drops: () => [['iron_ingot', 3 + (Math.random() * 3 | 0)]], build: buildGolem };
  MOB_XP.spider = 5; MOB_XP.iron_golem = 0;

  function guard(m, dt) {
    m.fightT = Math.max(0, (m.fightT || 0) - dt);
    if (m.fightT > 0.15) { const lift = Math.sin(Math.min(1, (0.55 - m.fightT) * 3) * Math.PI) * 1.9; m.L.armL.rotation.x = m.L.armR.rotation.x = -lift; }
    if (m.angry > 0) return;
    let foe = null, best = 14;
    for (const o of mobs) { if (!o.def.hostile || o.dead) continue; const d = o.pos.distanceTo(m.pos); if (d < best) { best = d; foe = o; } }
    if (!foe) return;
    m.wander = Math.atan2(foe.pos.x - m.pos.x, foe.pos.z - m.pos.z); m.ai = 1;
    if (best < 2.3 && !(m.fightT > 0)) {
      m.fightT = 0.55; foe.hurt = 0;
      damageMob(foe, 7, m.pos.x, m.pos.z, false);
      foe.vel.y = 8;
    }
  }

  let spawnWait = 3;
  function spawn(dt) {
    if ((spawnWait -= dt) > 0) return;
    spawnWait = 4;
    if (currentDim || !gameRule('doMobSpawning')) return;
    if (world.villages && typeof VILLAGES !== 'undefined') {
      const v = VILLAGES.nearest(player.pos.x, player.pos.z, 1);
      if (v && v.dist < 55 && !mobs.some(m => m.type === 'iron_golem' && Math.hypot(m.pos.x - v.x, m.pos.z - v.z) < 60) && chunks.has(ck(Math.floor(v.x / CS), Math.floor((v.z + 8) / CS)))) {
        const x = v.x + 1, z = v.z + 8;
        let y = Math.min(CH - 4, heightAt(x, z) + 6);
        while (y > 1 && !isSolid(getBlock(x, y - 1, z))) y--;
        spawnMob('iron_golem', x + 0.5, y, z + 0.5);
      }
    }
    if (world.mode !== 'survival' || world.difficulty === 'peaceful' || dayLight > 0.35 || mobs.filter(m => m.type === 'spider').length >= 3 || Math.random() > 0.55) return;
    const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 14;
    const x = Math.floor(player.pos.x + Math.sin(a) * r), z = Math.floor(player.pos.z + Math.cos(a) * r);
    if (!chunks.has(ck(Math.floor(x / CS), Math.floor(z / CS)))) return;
    let y = Math.min(CH - 3, Math.floor(player.pos.y) + 12);
    while (y > 1 && !isSolid(getBlock(x, y - 1, z))) y--;
    if (y > 1 && !isSolid(getBlock(x, y, z)) && !isWater(getBlock(x, y, z))) spawnMob('spider', x + 0.5, y, z + 0.5);
  }

  const baseMobs = updateMobs;
  updateMobs = function (dt) {
    baseMobs(dt);
    for (const m of mobs) {
      if (m.type === 'spider') {
        const moving = Math.hypot(m.vel.x, m.vel.z);
        for (const leg of m.L.spiderLegs) leg.rotation.z = leg.userData.side * (-0.5 + (moving > 0.2 ? Math.sin(m.walk * 2 + leg.userData.i * 2 + (leg.userData.side > 0 ? Math.PI : 0)) * 0.28 : 0));
        // climb: pressed against a wall while hunting
        if (world.mode === 'survival' && !player.dead && m.pos.distanceTo(player.pos) < 18) {
          const fx = m.pos.x + Math.sin(m.yaw) * (m.def.hw + 0.25), fz = m.pos.z + Math.cos(m.yaw) * (m.def.hw + 0.25);
          if (player.pos.y > m.pos.y - 0.5 && isSolid(blockAt(fx, m.pos.y + 0.3, fz))) { m.vel.y = 4.2; m.fall = 0; }
        }
      } else if (m.type === 'iron_golem') guard(m, dt);
    }
    spawn(dt);
  };
})();
