'use strict';
// ================= THE ENDER DRAGON =================
// Waits in the End. It circles the island and swoops at the player; arrows and swords both hurt it. Its health is kept
// with the world, and once slain it does not return.
item('dragon_egg', 'Dragon Egg', { stack: 1 });
paint('dragon_egg', [
  '', '',
  '......DDDD......',
  '.....DKPKKD.....',
  '....DKKKKKKD....',
  '...DKKPKKKKKD...',
  '...DKKKKKPKKD...',
  '..DKPKKKKKKKKD..',
  '..DKKKKPKKKKKD..',
  '..DKKKKKKKKPKD..',
  '...DKKPKKKKKD...',
  '....DDKKKKDD....',
  '......DDDD......',
], { D: [14, 8, 22], K: [34, 20, 52], P: [176, 84, 232] });
IT[ITN.dragon_egg].tile = TILE.dragon_egg;
atlasTex.needsUpdate = true;

const DRAGON = (() => {
  const HP = 200;
  function pixels(seed, rgb, speck) {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = hash3(x, seed, y, 31), f = 0.75 + r * 0.5;
      g.fillStyle = speck && r > 0.9 ? speck : 'rgb(' + rgb.map(v => Math.round(v * f)).join(',') + ')';
      g.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  }
  const hide = pixels(1, [38, 30, 48], '#5a3a78'), wing = pixels(2, [66, 52, 84]), eye = pixels(3, [226, 90, 255]);

  function build() {
    const g = new THREE.Group(), L = {};
    const box = (w, h, d, tex, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), entMat(tex)); m.position.set(x, y, z); (parent || g).add(m); return m; };
    box(1.7, 1.3, 3.2, hide, 0, 1.1, 0);
    L.neck = [];
    for (let i = 0; i < 4; i++) L.neck.push(box(0.65 - i * 0.04, 0.6 - i * 0.03, 0.62, hide, 0, 1.35, 1.85 + i * 0.58));
    L.head = new THREE.Group(); L.head.position.set(0, 1.45, 4.35); g.add(L.head);
    box(1.0, 0.8, 1.0, hide, 0, 0, 0, L.head); box(0.78, 0.36, 0.8, hide, 0, -0.2, 0.82, L.head);
    box(0.22, 0.14, 0.06, eye, -0.28, 0.14, 0.52, L.head); box(0.22, 0.14, 0.06, eye, 0.28, 0.14, 0.52, L.head);
    box(0.16, 0.5, 0.16, wing, -0.3, 0.6, -0.2, L.head); box(0.16, 0.5, 0.16, wing, 0.3, 0.6, -0.2, L.head);
    L.tailBits = [];
    for (let i = 0; i < 9; i++) L.tailBits.push(box(0.8 - i * 0.072, 0.7 - i * 0.062, 0.66, hide, 0, 1.15, -1.85 - i * 0.62));
    L.wings = [-1, 1].map(side => {
      const root = new THREE.Group(); root.position.set(side * 0.8, 1.6, 0.3); g.add(root);
      box(2.6, 0.18, 0.3, hide, side * 1.3, 0, 0.6, root); box(2.6, 0.05, 1.7, wing, side * 1.3, 0, -0.3, root);
      const tip = new THREE.Group(); tip.position.set(side * 2.6, 0, 0); root.add(tip);
      box(2.4, 0.12, 0.2, hide, side * 1.2, 0, 0.6, tip); box(2.4, 0.04, 1.4, wing, side * 1.2, 0, -0.15, tip);
      return { root, tip, side };
    });
    return { g, L };
  }

  MOBS.dragon = { n: 'Ender Dragon', hp: HP, hw: 1.7, h: 2.2, speed: 0, hostile: false, neutral: true, dmg: 0, drops: () => [], build };
  MOB_XP.dragon = 0;

  const bar = document.createElement('div'); bar.id = 'bossbar';
  const label = document.createElement('span'); label.textContent = 'Ender Dragon';
  const track = document.createElement('div'); const fill = document.createElement('i');
  track.appendChild(fill); bar.append(label, track); document.body.appendChild(bar);

  let boss = null, fly = null;     // fly: {pos, vel, mode, t, angle, bite}
  const floor = () => (typeof dimHeightAt === 'function' ? dimHeightAt(0, 0) : 60) || 60;

  function summon() {
    const y = floor() + 24;
    boss = spawnMob('dragon', 30, y, 0);
    boss.hp = world.dragonHp > 0 ? world.dragonHp : HP;
    fly = { pos: boss.pos.clone(), vel: new THREE.Vector3(0, 0, 8), mode: 'circle', t: 8, angle: 0, bite: 0 };
  }

  const want = new THREE.Vector3(), steer = new THREE.Vector3();
  function soar(dt) {
    const base = floor();
    fly.t -= dt; fly.bite -= dt; fly.angle += dt * 0.38;
    const aimPlayer = world.mode === 'survival' && !player.dead;
    if (fly.mode === 'circle') {
      want.set(Math.cos(fly.angle) * 30, base + 20 + Math.sin(fly.angle * 2.3) * 6, Math.sin(fly.angle) * 30);
      if (fly.t <= 0) { fly.mode = 'swoop'; fly.t = 5; sndc('dragon_idle', 90, 0.9, 0.8); }
    } else {
      want.set(player.pos.x, player.pos.y + 0.8, player.pos.z);
      if (fly.t <= 0 || !aimPlayer) { fly.mode = 'circle'; fly.t = 7 + Math.random() * 5; }
    }
    const speed = fly.mode === 'swoop' ? 17 : 12;
    steer.copy(want).sub(fly.pos);
    if (steer.lengthSq() > 1) steer.setLength(speed);
    fly.vel.lerp(steer, Math.min(1, dt * 1.3));
    fly.pos.addScaledVector(fly.vel, dt);
    fly.pos.y = Math.max(base + 1, fly.pos.y);
    const near = fly.pos.distanceTo(player.pos);
    if (fly.mode === 'swoop' && near < 4.2 && fly.bite <= 0 && aimPlayer) {
      fly.bite = 2; fly.mode = 'circle'; fly.t = 7;
      hurtPlayer(8, fly.pos.x, fly.pos.z, 'Ender Dragon');
      player.vel.y = 11;
    }
    // never let it drift far enough from the player to be unloaded
    if (near > 85) fly.pos.lerp(player.pos, 0.02);

    boss.pos.copy(fly.pos); boss.vel.set(0, 0, 0); boss.fall = 0; boss.panic = 0; boss.angry = 0;
    boss.yaw = Math.atan2(fly.vel.x, fly.vel.z);
    boss.g.position.copy(fly.pos); boss.g.rotation.y = boss.yaw; boss.g.visible = true;
    const t = performance.now() / 1000, beat = Math.sin(t * (fly.mode === 'swoop' ? 3 : 5));
    for (const w of boss.L.wings) { w.root.rotation.z = w.side * beat * 0.5; w.tip.rotation.z = w.side * Math.sin(t * 5 - 0.8) * 0.45; }
    boss.L.tailBits.forEach((b, i) => { b.position.x = Math.sin(t * 2 - i * 0.55) * i * 0.075; b.position.y = 1.15 + Math.sin(t * 5 - i * 0.5) * 0.07 * i; });
    boss.L.neck.forEach((b, i) => { b.position.y = 1.35 + i * 0.03 + Math.sin(t * 5 - 1 - i * 0.4) * 0.06 * i; });
    boss.L.head.position.y = boss.L.neck[3].position.y + 0.1;
  }

  function slain(m) {
    world.dragonDead = true; delete world.dragonHp;
    for (let i = 0; i < 14; i++) setTimeout(() => { if (playing) burstColor(m.pos.x + (Math.random() - 0.5) * 6, m.pos.y + Math.random() * 3, m.pos.z + (Math.random() - 0.5) * 6, 0xc060ff, 14); }, i * 140);
    gainXP(600);
    if (addItem(ITN.dragon_egg, 1)) dropItem(stack(ITN.dragon_egg, 1), player.pos.x, player.pos.y + 1.4, player.pos.z, false);
    chat('§dThe Ender Dragon has been slain. The End is yours.');
    saveWorld();
  }

  const baseDamage = damageMob;
  damageMob = function (m, amt, fromX, fromZ, byPlayer) {
    const alive = !m.dead;
    baseDamage(m, amt, fromX, fromZ, byPlayer);
    if (m.type !== 'dragon') return;
    if (alive && m.dead) { slain(m); boss = null; }
    else if (!m.dead) { world.dragonHp = m.hp; if (fly) { fly.mode = 'circle'; fly.t = Math.max(fly.t, 3); } }
  };

  const baseMobs = updateMobs;
  updateMobs = function (dt) {
    baseMobs(dt);
    if (boss && !mobs.includes(boss)) boss = null;
    if (currentDim === 2 && !world.dragonDead) {
      if (!boss && chunks.has(ck(Math.floor(player.pos.x / CS), Math.floor(player.pos.z / CS)))) summon();
      if (boss) soar(dt);
    }
    const show = !!boss && currentDim === 2;
    bar.style.display = show ? 'block' : 'none';
    if (show) fill.style.width = Math.max(0, boss.hp / HP * 100) + '%';
  };
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { boss = null; fly = null; bar.style.display = 'none'; baseClear(); };

  return { boss: () => boss };
})();
