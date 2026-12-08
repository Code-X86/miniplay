'use strict';
// ================= BOATS =================
// Craft from five planks. Use on water to place, use the boat to board, steer with forward/back/left/right, sneak to
// get out. Sneak-use an empty boat to pick it up. Boats are saved with the world.
item('boat', 'Oak Boat', { stack: 1 });
paint('boat', [
  '', '', '', '', '', '',
  '.D............D.',
  '.DHHHHHHHHHHHHD.',
  '.DLLLLLLLLLLLLD.',
  '..DHHHHHHHHHHD..',
  '...DDDDDDDDDD...',
], { H: [164, 128, 76], L: [190, 154, 98], D: [96, 70, 38] });
IT[ITN.boat].tile = TILE.boat;
atlasTex.needsUpdate = true;
shaped(['P.P', 'PPP'], { P: PLANKS }, 'boat');

const BOATS = (() => {
  const list = [];            // {pos, yaw, speed, vy, g, d}
  let riding = null;

  const woodTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const f = (y % 4 === 3 ? 0.62 : 0.86) + hash3(x, 5, y, 41) * 0.24;
      g.fillStyle = 'rgb(' + Math.round(170 * f) + ',' + Math.round(128 * f) + ',' + Math.round(76 * f) + ')';
      g.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  })();

  function model() {
    const g = new THREE.Group(), mat = entMat(woodTex);
    const plank = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); };
    plank(1.1, 0.14, 1.75, 0, 0.07, 0);
    plank(0.14, 0.42, 1.75, -0.62, 0.3, 0); plank(0.14, 0.42, 1.75, 0.62, 0.3, 0);
    plank(1.38, 0.42, 0.14, 0, 0.3, -0.94); plank(1.38, 0.42, 0.14, 0, 0.3, 0.94);
    plank(1.1, 0.07, 0.24, 0, 0.3, -0.35);
    return g;
  }

  function add(x, y, z, yaw, d) {
    const b = { pos: new THREE.Vector3(x, y, z), yaw, speed: 0, vy: 0, g: model(), d: d | 0 };
    b.g.position.copy(b.pos); b.g.rotation.y = yaw; scene.add(b.g);
    list.push(b);
    return b;
  }
  function removeAt(i) { const b = list[i]; scene.remove(b.g); b.g.children.forEach(c => c.geometry.dispose()); list.splice(i, 1); if (riding === b) riding = null; }
  function clear() { while (list.length) removeAt(list.length - 1); riding = null; }

  // nearest boat the view ray passes through
  function aimed(reach) {
    const o = camera.position, dir = lookDir();
    let best = null, bt = reach;
    for (const b of list) {
      if (b.d !== currentDim) continue;
      const cx = b.pos.x - o.x, cy = b.pos.y + 0.3 - o.y, cz = b.pos.z - o.z;
      const t = cx * dir.x + cy * dir.y + cz * dir.z;
      if (t < 0 || t > bt) continue;
      if (Math.hypot(cx - dir.x * t, cy - dir.y * t, cz - dir.z * t) < 0.9) { best = b; bt = t; }
    }
    return best;
  }

  function board(b) { riding = b; player.fly = false; player.yaw = b.yaw + Math.PI; }
  function leave() {
    const b = riding; if (!b) return;
    riding = null;
    player.pos.set(b.pos.x, b.pos.y + 0.7, b.pos.z); player.vel.set(0, 5, 0); player.fallStart = null;
  }

  const baseUse = useItem;
  useItem = function () {
    const boat = !riding && aimed(4.5);
    if (boat) {
      if (!player.sneak) { board(boat); return; }
      if (world.mode !== 'creative' && addItem(ITN.boat, 1)) return;
      removeAt(list.indexOf(boat));
      return;
    }
    const s = held();
    if (s && s.id === ITN.boat) {
      const w = raycast(6, true);
      if (w && isWater(w.id)) {
        add(w.x + 0.5, w.y + 0.85, w.z + 0.5, player.yaw + Math.PI, currentDim);
        if (world.mode === 'survival') consumeHeld();
        sndc('step_water', 300, 0.2, 0.4);
      }
      return;
    }
    baseUse();
  };

  function drive(b, dt, controls) {
    const K = controls ? keys : {};
    const afloat = isWater(getBlock(Math.floor(b.pos.x), Math.floor(b.pos.y - 0.05), Math.floor(b.pos.z)));
    const driven = riding === b;
    if (driven) {
      if (K.KeyA) b.yaw += 1.9 * dt;
      if (K.KeyD) b.yaw -= 1.9 * dt;
      const want = K.KeyW ? (afloat ? 9 : 1.2) : K.KeyS ? -2.5 : 0;
      b.speed += (want - b.speed) * Math.min(1, dt * (K.KeyW || K.KeyS ? 1.4 : 0.9));
    } else b.speed *= 1 - Math.min(1, dt * 1.5);
    if (!afloat) b.speed *= 1 - Math.min(1, dt * 3);

    if (afloat) {
      // ride at the surface: rise while more water is above, otherwise settle just under the block top
      const above = isWater(getBlock(Math.floor(b.pos.x), Math.floor(b.pos.y + 0.3), Math.floor(b.pos.z)));
      const rest = Math.floor(b.pos.y - 0.05) + 0.85;
      b.vy = above ? 2 : (rest - b.pos.y) * 6;
    } else b.vy = Math.max(-18, b.vy - 24 * dt);
    if (moveBox(b.pos, 0.6, 0.5, 'y', b.vy * dt)) b.vy = 0;
    const dx = Math.sin(b.yaw) * b.speed * dt, dz = Math.cos(b.yaw) * b.speed * dt;
    const hitX = moveBox(b.pos, 0.6, 0.5, 'x', dx), hitZ = moveBox(b.pos, 0.6, 0.5, 'z', dz);
    if (hitX || hitZ) b.speed *= 0.35;
  }

  const basePlayer = updatePlayer;
  updatePlayer = function (dt, controls) {
    if (riding && (player.dead || riding.d !== currentDim)) riding = null;
    if (riding && controls && (keys.ShiftLeft || keys.ShiftRight)) leave();
    basePlayer(dt, controls);
    for (const b of list) {
      b.g.visible = b.d === currentDim;
      if (!b.g.visible || !chunks.has(ck(Math.floor(b.pos.x / CS), Math.floor(b.pos.z / CS)))) continue;
      drive(b, dt, controls);
      b.g.position.copy(b.pos); b.g.rotation.y = b.yaw;
    }
    if (riding) {   // seated: the boat decides where the player is
      player.pos.set(riding.pos.x, riding.pos.y - 0.45, riding.pos.z);
      player.vel.set(0, 0, 0); player.fallStart = null; player.onGround = false; player.sprint = false;
    }
  };

  const baseSave = saveWorld;
  saveWorld = function (now) {
    if (world) world.boats = list.map(b => [+b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2), +b.yaw.toFixed(2), b.d]);
    baseSave(now);
  };
  // boats carry their dimension, so they are only rebuilt when a world is opened (not on dimension travel)
  const baseStart = startGame;
  startGame = function () {
    clear();
    for (const s of (world && Array.isArray(world.boats) ? world.boats : [])) if (Array.isArray(s) && s.every(Number.isFinite)) add(s[0], s[1], s[2], s[3], s[4]);
    baseStart();
  };
  const baseStop = stopGame;
  stopGame = function () { baseStop(); clear(); };

  return { add, list, aimed, board, leave, riding: () => riding };
})();
