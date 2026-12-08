'use strict';
// ================= HORSES =================
// Horses graze on plains and meadows. Use one to climb on, steer by looking, jump with the jump key, sneak to get off.
const HORSES = (() => {
  const COATS = [[128, 84, 48], [70, 50, 36], [196, 170, 132], [214, 210, 202], [38, 34, 32]];
  const coats = COATS.map((rgb, i) => {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const f = 0.86 + hash3(x, i, y, 73) * 0.26;
      g.fillStyle = 'rgb(' + rgb.map(v => Math.round(v * f)).join(',') + ')'; g.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  });
  const dark = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 4;
    const g = c.getContext('2d'); g.fillStyle = '#241a14'; g.fillRect(0, 0, 4, 4);
    return new THREE.CanvasTexture(c);
  })();

  function build() {
    const coat = coats[Math.floor(Math.random() * coats.length)];
    const g = new THREE.Group(), L = {};
    const box = (w, h, d, tex, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), entMat(tex)); m.position.set(x, y, z); (parent || g).add(m); return m; };
    box(0.66, 0.66, 1.35, coat, 0, 1.12, -0.05);
    L.head = new THREE.Group(); L.head.position.set(0, 1.35, 0.55); g.add(L.head);
    const neck = box(0.3, 0.72, 0.34, coat, 0, 0.24, 0.08, L.head); neck.rotation.x = 0.55;
    box(0.34, 0.34, 0.6, coat, 0, 0.58, 0.46, L.head);
    box(0.08, 0.17, 0.06, coat, -0.11, 0.83, 0.25, L.head); box(0.08, 0.17, 0.06, coat, 0.11, 0.83, 0.25, L.head);
    const mane = box(0.12, 0.72, 0.1, dark, 0, 0.32, -0.13, L.head); mane.rotation.x = 0.55;
    L.legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
      const leg = new THREE.Group(); leg.position.set(sx * 0.2, 0.82, sz * 0.52 - 0.05); g.add(leg);
      box(0.2, 0.72, 0.2, coat, 0, -0.36, 0, leg); box(0.22, 0.12, 0.22, dark, 0, -0.76, 0, leg);
      return leg;
    });
    L.tail = new THREE.Group(); L.tail.position.set(0, 1.36, -0.73); g.add(L.tail);
    box(0.16, 0.72, 0.16, dark, 0, -0.34, -0.04, L.tail);
    return { g, L };
  }

  MOBS.horse = { n: 'Horse', hp: 30, hw: 0.55, h: 1.7, speed: 1.9, hostile: false, drops: () => [['leather', Math.random() * 3 | 0]], build };
  MOB_XP.horse = 2;

  let ride = null;            // {m, pos, vy, ground, speed, walk}
  function mount(m) { ride = { m, pos: m.pos.clone(), vy: 0, ground: false, vx: 0, vz: 0, walk: 0, speed: 0, yaw: player.yaw + Math.PI }; player.fly = false; sndc('horse_idle', 240, 0.25, 0.35); }
  function dismount() {
    if (!ride) return;
    const p = ride.pos;
    ride.m.L.head.position.y = 1.35;
    player.pos.set(p.x, p.y + 1.8, p.z); player.vel.set(0, 3, 0); player.fallStart = null;
    ride = null;
  }

  const baseInteract = mobInteract;
  mobInteract = function (m, s, d) {
    if (m && m.type === 'horse' && !m.dead && !m.baby && !ride && !player.sneak && !(s && (itemDef(s.id).key === 'apple' || itemDef(s.id).key === 'wheat'))) { mount(m); return true; }
    return baseInteract(m, s, d);
  };

  function gallop(dt, controls) {
    const K = controls ? keys : {}, p = ride.pos, m = ride.m;
    const fwd = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), side = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0);
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    const wet = isWater(getBlock(Math.floor(p.x), Math.floor(p.y + 0.5), Math.floor(p.z)));
    const top = wet ? 3 : fwd > 0 ? 11 : 3.5;
    let wx = -sin * fwd + cos * side, wz = -cos * fwd - sin * side;
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx = wx / len * top; wz = wz / len * top; }
    const a = Math.min(1, dt * (ride.ground ? 5 : 1.5));
    ride.vx += (wx - ride.vx) * a; ride.vz += (wz - ride.vz) * a;
    if (wet) ride.vy = Math.min(ride.vy + 20 * dt, 2.5);
    else ride.vy = Math.max(-30, ride.vy - 28 * dt);
    if (K.Space && ride.ground) { ride.vy = 10.5; ride.ground = false; }
    ride.ground = false;
    if (moveBox(p, 0.55, 1.7, 'y', ride.vy * dt)) { if (ride.vy < 0) ride.ground = true; ride.vy = 0; }
    for (const [axis, v] of [['x', ride.vx], ['z', ride.vz]]) {
      const before = p.clone();
      if (!moveBox(p, 0.55, 1.7, axis, v * dt)) continue;
      // walk up a single block without jumping
      const blocked = p.clone();
      p.copy(before);
      if (moveBox(p, 0.55, 1.7, 'y', 1.05)) { p.copy(blocked); continue; }
      moveBox(p, 0.55, 1.7, axis, v * dt);
      moveBox(p, 0.55, 1.7, 'y', -1.05);
      if (Math.abs(p[axis] - before[axis]) < 1e-3) p.copy(blocked);
    }
    const speed = Math.hypot(ride.vx, ride.vz);
    if (speed > 0.4) ride.yaw = fwd < 0 ? Math.atan2(-ride.vx, -ride.vz) : Math.atan2(ride.vx, ride.vz);
    ride.walk += speed * dt * 1.7;
    ride.speed = speed;
    pose();
  }

  // the ridden horse's model; also reapplied after the animals' own behaviour has run
  function pose() {
    const m = ride.m, speed = ride.speed || 0;
    const swing = Math.sin(ride.walk * 2) * Math.min(0.9, speed / 8);
    m.L.legs[0].rotation.x = swing; m.L.legs[1].rotation.x = swing * 0.7; m.L.legs[2].rotation.x = -swing * 0.7; m.L.legs[3].rotation.x = -swing;
    m.L.tail.rotation.x = 0.3 + Math.min(1, speed / 11);
    m.L.head.position.y = 1.1; m.L.head.rotation.set(0.38 + swing * 0.1, 0, 0); m.headYaw = m.headPitch = 0;   // head down, clear of the view
    m.pos.copy(ride.pos); m.vel.set(0, 0, 0); m.fall = 0; m.panic = 0; m.wander = null; m.ai = 1; m.yaw = ride.yaw;
    m.g.position.copy(ride.pos); m.g.rotation.y = ride.yaw;
  }

  let spawnWait = 5;
  function spawn(dt) {
    if ((spawnWait -= dt) > 0) return;
    spawnWait = 6;
    if (currentDim || !gameRule('doMobSpawning') || dayLight < 0.5 || mobs.filter(m => m.type === 'horse').length >= 3 || Math.random() > 0.5) return;
    const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 20;
    const x = Math.floor(player.pos.x + Math.sin(a) * r), z = Math.floor(player.pos.z + Math.cos(a) * r);
    if (!chunks.has(ck(Math.floor(x / CS), Math.floor(z / CS)))) return;
    const b = surface(x, z).b;
    if (b !== 'plains' && b !== 'meadow') return;
    let y = Math.min(CH - 4, heightAt(x, z) + 5);
    while (y > 1 && !isSolid(getBlock(x, y - 1, z))) y--;
    if (getBlock(x, y - 1, z) !== BL.grass) return;
    for (let i = 0; i < 2; i++) spawnMob('horse', x + 0.5 + i * 1.6, y, z + 0.5);
  }

  const baseMobs = updateMobs;
  updateMobs = function (dt) {
    baseMobs(dt);
    if (ride && mobs.includes(ride.m)) pose();
    spawn(dt);
  };
  const basePlayer = updatePlayer;
  updatePlayer = function (dt, controls) {
    if (ride && (player.dead || ride.m.dead || !mobs.includes(ride.m))) ride = null;
    if (ride && controls && (keys.ShiftLeft || keys.ShiftRight)) dismount();
    basePlayer(dt, controls);
    if (!ride) return;
    gallop(dt, controls);
    player.pos.set(ride.pos.x, ride.pos.y + 0.8, ride.pos.z);
    player.vel.set(0, 0, 0); player.fallStart = null; player.onGround = false; player.sprint = false;
  };
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { ride = null; baseClear(); };

  return { mount, dismount, riding: () => ride };
})();
