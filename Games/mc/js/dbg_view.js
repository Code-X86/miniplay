'use strict';
// ================= DEBUG TOOLKIT: player, camera, world view, diagnostics =================
(() => {
  const { add, toggle, hooks, store, save, say, note, warn, num, flag, box } = DBG;
  const P = () => player.pos;
  const lookBlock = (d = 120) => raycast(d);
  const blockNamed = word => {
    const w = String(word || '').toLowerCase().replace(/[\s-]+/g, '_');
    if (!w) return null;
    const b = B.find(x => x && (x.key === w || x.n.toLowerCase().replace(/[\s-]+/g, '_') === w));
    return b ? B.filter(x => x && x.n === b.n).map(x => x.id) : null;
  };
  const blockWords = () => [...new Set(B.filter(Boolean).map(b => b.key))];
  // visit loaded chunks around the player, nearest first
  function chunksNear(range) {
    const pcx = Math.floor(P().x / CS), pcz = Math.floor(P().z / CS), out = [];
    for (let dz = -range; dz <= range; dz++) for (let dx = -range; dx <= range; dx++) { const c = chunks.get(ck(pcx + dx, pcz + dz)); if (c) out.push([dx * dx + dz * dz, c]); }
    return out.sort((a, b) => a[0] - b[0]).map(a => a[1]);
  }
  const cellOf = (c, i) => [c.cx * CS + (i % CS), Math.floor(i / (CS * CS)), c.cz * CS + (Math.floor(i / CS) % CS)];

  // ---------- player ----------
  const me = { god: false, nofall: false, instabreak: false, noclip: false, reach: 0, jump: 1, gravity: 1, scale: 1 };
  const baseHurt = hurtPlayer;
  hurtPlayer = function (n, fx, fz, source) { if (me.god || (me.nofall && source === 'fall')) return; return baseHurt.apply(this, arguments); };
  const baseBreak = breakTime;
  breakTime = function (id) { const t = baseBreak.apply(this, arguments); return me.instabreak && t >= 0 ? 0 : t; };
  const baseRay = raycast;
  raycast = function (maxD, water) { return baseRay(maxD === undefined ? me.reach || 5 : maxD, water); };
  const baseRayMobs = raycastMobs;
  raycastMobs = function (o, dir, maxD) { return baseRayMobs(o, dir, me.reach && maxD === 3.5 ? me.reach : maxD); };
  const baseMove = moveBox;
  moveBox = function (p, hw, h, ax, amt) { if (me.noclip && p === player.pos) { p[ax] += amt; return false; } return baseMove(p, hw, h, ax, amt); };

  toggle('god', 'Player', 'God mode: no damage or hunger', () => me.god, v => { me.god = v; });
  toggle('nofall', 'Player', 'No fall damage', () => me.nofall, v => { me.nofall = v; });
  toggle('instabreak', 'Player', 'Instant breaking', () => me.instabreak, v => { me.instabreak = v; });
  toggle('noclip', 'Player', 'Noclip: fly through blocks', () => me.noclip, v => { me.noclip = v; player.fly = v || (world.mode === 'creative' && player.fly); player.vel.set(0, 0, 0); });
  add('reach', { group: 'Player', desc: 'How far you can reach', usage: '<2-100|reset>', ask: true, example: '30', run: a => { me.reach = a[0] === 'reset' ? 0 : num(a[0], 30, 2, 100); say(me.reach ? 'Reach ' + me.reach : 'Reach back to normal'); } });
  add('jump', { group: 'Player', desc: 'Jump height multiplier', usage: '<0.5-20|reset>', ask: true, example: '4', run: a => { me.jump = a[0] === 'reset' ? 1 : num(a[0], 4, 0.5, 20); say('Jump height x' + me.jump); } });
  add('gravity', { group: 'Player', desc: 'Gravity strength for you and mobs (1 is normal)', usage: '<0.05-4|reset>', ask: true, example: '0.2', run: a => { me.gravity = a[0] === 'reset' ? 1 : num(a[0], 0.2, 0.05, 4); say('Gravity x' + me.gravity); } });
  add('scale', { group: 'Player', desc: 'Your view height and body size (hitbox stays the same)', usage: '<0.3-6|reset>', ask: true, example: '3', run: a => { me.scale = a[0] === 'reset' ? 1 : num(a[0], 3, 0.3, 6); if (me.scale === 1 && avatar) avatar.g && avatar.g.scale.setScalar(1); say('Scale x' + me.scale); } });
  hooks.player.push({ after(dt, wasGround) {
    const v = player.vel;
    if (me.noclip) { player.fly = true; player.fallStart = null; }
    if (me.jump !== 1 && wasGround && !player.fly && v.y === 8.6) v.y = 8.6 * Math.sqrt(me.jump);
    if (me.gravity !== 1 && !player.fly && !player.onGround && !player.inWater) v.y += 28 * dt * (1 - me.gravity);
    if (me.god && (player.health < 20 || player.hunger < 20)) { player.health = 20; player.hunger = 20; player.air = 15; hudDirty = true; }
  } });
  hooks.sim.push(dt => { if (me.gravity !== 1 && !DBG.speed.halted()) for (const m of mobs) if (!m.onGround && !m.def.aquatic) { m.vel.y += 28 * dt * (1 - me.gravity); if (me.gravity < 1) m.fall = 0; } });

  add('kit', { group: 'Player', desc: 'Save and reload your inventory', usage: 'save|load|delete <name> | list', ask: true, example: 'save one', run: a => {
    const name = a[1], has = Object.prototype.hasOwnProperty.call(store.kits, name || '');
    if (a[0] === 'save' && name && name !== '__proto__') { store.kits[name] = JSON.stringify({ slots: inv.slots, armor: inv.armor || [] }); save(); return say('Saved kit ' + name); }
    if (a[0] === 'load' && has) { const k = JSON.parse(store.kits[name]); inv.slots.forEach((_, i) => { inv.slots[i] = k.slots[i] || null; }); if (inv.armor) inv.armor.forEach((_, i) => { inv.armor[i] = k.armor[i] || null; }); hudDirty = true; return say('Loaded kit ' + name); }
    if (a[0] === 'delete' && has) { delete store.kits[name]; save(); return say('Deleted kit ' + name); }
    note('Kits: ' + (Object.keys(store.kits).join(', ') || 'none') + '   (/kit save <name>)');
  } });

  const trail = []; let trailT = 0;
  hooks.sim.push(dt => { trailT += dt; if (trailT >= 0.5) { trailT = 0; trail.push([P().x, P().y, P().z, currentDim]); if (trail.length > 120) trail.shift(); } });
  add('rewind', { group: 'Player', desc: 'Jump back to where you were a few seconds ago', usage: '[seconds]', run: a => {
    const back = Math.round(num(a[0], 10, 1, 60) * 2), at = trail[Math.max(0, trail.length - back)];
    if (!at || at[3] !== currentDim) return warn('No earlier position here yet');
    P().set(at[0], at[1], at[2]); player.vel.set(0, 0, 0); player.fallStart = null; trail.length = Math.max(0, trail.length - back); say('Rewound');
  } });

  // ---------- free camera and camera paths ----------
  const cam = { free: false, pos: new THREE.Vector3(), view: 0, path: [], play: null };
  function setFree(v) {
    if (v === cam.free) return;
    cam.free = v;
    if (v) { cam.pos.copy(camera.position); cam.view = viewMode; viewMode = 1; player.vel.set(0, 0, 0); } else { viewMode = cam.view; cam.play = null; }
  }
  toggle('freecam', 'Camera', 'Free camera: fly the view while you stay put', () => cam.free, setFree);
  hooks.player.push({ before(dt, controls) {
    if (!cam.free) return false;
    if (controls && !cam.play) {
      const sp = (keys.KeyR || keys.ControlLeft ? 36 : 12) * dt, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      cam.pos.x += (-sin * f + cos * s) * sp; cam.pos.z += (-cos * f - sin * s) * sp;
      cam.pos.y += ((keys.Space ? 1 : 0) - (keys.ShiftLeft || keys.KeyC ? 1 : 0)) * sp;
    }
    return true;
  } });
  const ease = t => t * t * (3 - 2 * t);
  hooks.cam.push(dt => {
    if (me.scale !== 1 && !cam.free) { camera.position.y += EYE * (me.scale - 1); if (typeof avatar !== 'undefined' && avatar && avatar.g) avatar.g.scale.setScalar(me.scale); }
    if (!cam.free) return;
    if (cam.play) {
      const { points, length } = cam.play;
      cam.play.t += dt;
      const at = Math.min(points.length - 1, cam.play.t / length * (points.length - 1)), i = Math.min(points.length - 2, Math.floor(at)), k = ease(at - i);
      const a = points[i], b = points[i + 1], turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      cam.pos.lerpVectors(a.pos, b.pos, k); player.yaw = a.yaw + turn * k; player.pitch = a.pitch + (b.pitch - a.pitch) * k;
      if (cam.play.t >= length) { cam.play = null; say('Camera path finished'); }
    }
    camera.position.copy(cam.pos); camera.rotation.set(player.pitch, player.yaw, 0); camera.updateMatrixWorld();
  });
  add('path', { group: 'Camera', desc: 'Record a camera path in free camera, then play it', usage: 'add | play [seconds] | clear', ask: true, example: 'add', words: () => ['add', 'play', 'clear'], run: a => {
    if (a[0] === 'clear') { cam.path = []; cam.play = null; return say('Path cleared'); }
    if (a[0] === 'play') {
      if (cam.path.length < 2) return warn('Add at least two points first');
      setFree(true); cam.play = { points: cam.path.slice(), length: num(a[1], (cam.path.length - 1) * 4, 1, 600), t: 0 }; return say('Playing');
    }
    cam.path.push({ pos: camera.position.clone(), yaw: player.yaw, pitch: player.pitch }); say('Point ' + cam.path.length + ' added');
  } });

  // ---------- time ----------
  add('slowmo', { group: 'Time', desc: 'Slow the world down (you move normally)', usage: '[0.05-0.9|off]', run: a => { const v = a[0] === 'off' || (!a[0] && DBG.speed.speed < 1) ? 1 : num(a[0], 0.25, 0.05, 0.9); DBG.speed.speed = v; say(v === 1 ? 'Normal speed' : 'World at ' + v + 'x'); } });
  add('fastforward', { group: 'Time', desc: 'Speed the world up', usage: '[2-8|off]', run: a => { const v = a[0] === 'off' || (!a[0] && DBG.speed.speed > 1) ? 1 : num(a[0], 4, 2, 8); DBG.speed.speed = v; say(v === 1 ? 'Normal speed' : 'World at ' + v + 'x'); } });
  toggle('freeze', 'Time', 'Freeze: stop everything and all sound (you can still move)', () => DBG.speed.speed === 0, v => { DBG.speed.speed = v ? 0 : 1; });
  add('step', { group: 'Time', desc: 'While frozen, advance a moment', usage: '[seconds]', run: a => { if (DBG.speed.speed !== 0) return warn('Use /freeze first'); DBG.speed.step = num(a[0], 0.5, 0.05, 30); say('Stepped ' + DBG.speed.step + 's'); } });
  let lapse = 0;
  add('timelapse', { group: 'Time', desc: 'Run the day and night cycle fast', usage: '[speed|off]', isOn: () => lapse > 0, run: a => { lapse = a[0] === 'off' || (!a[0] && lapse) ? 0 : num(a[0], 60, 2, 600); say(lapse ? 'Timelapse x' + lapse : 'Timelapse off'); } });
  hooks.sim.push(dt => { if (lapse && !DBG.speed.halted() && gameRule('doDaylightCycle')) time = (time + dt * lapse / 1200) % 1; });

  // ---------- how the world looks ----------
  let bright = false, wire = false, disco = false;
  // the game rewrites these every frame, so the values are overridden where they are read
  let minLight = chunkShared.uMinLight.value;
  Object.defineProperty(chunkShared.uMinLight, 'value', { get: () => bright ? 0.9 : minLight, set: v => { minLight = v; } });
  chunkShared.uDimAmb.value.copy = function (c) { THREE.Color.prototype.copy.call(this, c); if (bright) this.setRGB(0.75, 0.75, 0.75); return this; };
  const baseEntLight = entLight, baseLightAt = lightAt;
  lightAt = function (x, y, z) { return bright ? 1 : baseLightAt(x, y, z); };   // the hand and held item
  entLight = function (x, y, z) { const l = baseEntLight(x, y, z); return bright ? [1, l[1]] : l; };
  toggle('fullbright', 'View', 'Fullbright: light up caves and night', () => bright, v => { bright = v; });
  toggle('wireframe', 'View', 'Wireframe terrain', () => wire, v => { wire = v; for (const m of chunkMats) m.wireframe = v; });
  toggle('disco', 'View', 'Disco colours', () => disco, v => { disco = v; if (!v) renderer.domElement.style.filter = ''; });
  hooks.frame.push(now => { if (disco) renderer.domElement.style.filter = 'hue-rotate(' + Math.round(now / 6 % 360) + 'deg) saturate(1.8)'; });

  // x-ray: hide the terrain and draw only the wanted blocks
  const XMAX = 20000;
  const xray = { ids: null, mesh: null, wait: 0, label: '' };
  const cube = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  function xrayClear() {
    if (xray.mesh) { scene.remove(xray.mesh); xray.mesh.material.dispose(); xray.mesh = null; }
    if (xray.ids) for (const m of chunkMats) m.visible = true;
    xray.ids = null;
  }
  function xrayBuild() {
    const want = new Set(xray.ids), found = [];
    for (const c of chunksNear(4)) {
      const end = Math.min(c.d.length, (c.maxY + 1) * CS * CS);
      for (let i = 0; i < end && found.length < XMAX; i++) if (want.has(c.d[i])) found.push(cellOf(c, i));
      if (found.length >= XMAX) break;
    }
    if (!xray.mesh) { xray.mesh = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: 0x4dffea, fog: false }), XMAX); xray.mesh.frustumCulled = false; scene.add(xray.mesh); }
    const m4 = new THREE.Matrix4(), shade = new THREE.Color();
    found.forEach(([x, y, z], i) => { m4.makeTranslation(x + 0.5, y + 0.5, z + 0.5); xray.mesh.setMatrixAt(i, m4); const k = 0.55 + 0.45 * (((x * 7 + y * 13 + z * 5) % 5 + 5) % 5) / 4; xray.mesh.setColorAt(i, shade.setRGB(k, k, k)); });
    xray.mesh.count = found.length; xray.mesh.instanceMatrix.needsUpdate = true; if (xray.mesh.instanceColor) xray.mesh.instanceColor.needsUpdate = true;
  }
  add('xray', { group: 'View', desc: 'Show only one kind of block', usage: '<block|off>', ask: true, example: 'diamond_ore', words: blockWords, run: a => {
    const ids = a[0] && a[0] !== 'off' ? blockNamed(a.join('_')) : null;
    if (a[0] && a[0] !== 'off' && !ids) return warn('No block called ' + a.join(' '));
    xrayClear();
    if (!ids) return say('X-ray off');
    xray.ids = ids; xray.label = B[ids[0]].n; for (const m of chunkMats) m.visible = false; xrayBuild(); xray.wait = 2;
    say('X-ray: ' + xray.label + ' (' + xray.mesh.count + (xray.mesh.count >= XMAX ? '+' : '') + ' nearby)');
  } });
  hooks.sim.push(dt => { if (xray.ids && (xray.wait -= dt) <= 0) { xray.wait = 3; xrayBuild(); } });

  // ---------- inspect ----------
  let inspect = false, inspectT = 0;
  const inspectBox = box('left:50%;top:calc(50% + 24px);transform:translateX(-50%)');
  toggle('inspect', 'Info', 'Inspect: name what you look at', () => inspect, v => { inspect = v; if (!v) inspectBox.style.display = 'none'; });
  hooks.frame.push((now, visible) => {
    if (!inspect || now - inspectT < 100) return;
    inspectT = now;
    const dir = lookDir(), mob = raycastMobs(camera.position, dir, 40), block = lookBlock(40);
    let text = '';
    if (mob && (!block || mob.t < block.t)) { const m = mob.mob; text = m.def.n + (m.name ? ' "' + m.name + '"' : '') + '\nHealth ' + Math.ceil(m.hp) + ' / ' + m.def.hp + '\n' + mob.t.toFixed(1) + ' blocks away'; }
    else if (block) { const f = block.face, lx = block.x + f[0], ly = block.y + f[1], lz = block.z + f[2]; text = B[block.id].n + '  (' + B[block.id].key + ' #' + block.id + ')\nAt ' + block.x + ' ' + block.y + ' ' + block.z + '\nLight ' + Math.round(baseLightAt(lx + 0.5, ly + 0.5, lz + 0.5) * 15) + ' / 15' + (skyAt(lx, ly, lz) ? '  open sky' : ''); }
    inspectBox.textContent = text; inspectBox.style.display = text && visible ? 'block' : 'none';
  });

  // ---------- ESP labels, tracers, dark spots, finder ----------
  let labels = false, tracers = false, spawns = false, dark = [], darkT = 0, find = null;
  const baseEsp = COMMANDS.esp;
  COMMANDS.esp = a => { if (DBG.on() && a[0] === 'labels') { labels = !labels; return say('ESP labels ' + (labels ? 'on' : 'off')); } return baseEsp(a); };
  add('labels', { group: 'View', desc: 'Names, distance and health on ESP boxes', usage: '[on|off]', isOn: () => labels, run: a => { labels = flag(a, labels); say('ESP labels ' + (labels ? 'on' : 'off')); } });
  toggle('tracers', 'View', 'Tracers: lines to ESP targets', () => tracers, v => { tracers = v; });
  // what the current ESP targets point at: [x, y, z, label]
  function targetsNow(limit) {
    const out = [];
    for (const t of DEBUG.targets.values()) {
      if (t.kind === 'block') {
        const pts = t.lines.points, o = t.lines.position;
        for (let i = 0; i < pts.length && i < limit * 72; i += 72) out.push([pts[i] + o.x + 0.5, pts[i + 1] + 0.5, pts[i + 2] + o.z + 0.5, t.label, t.color]);
      } else if (t.kind === 'items') for (const e of droppedItems.slice(0, limit)) out.push([e.pos.x, e.pos.y + 0.4, e.pos.z, 'item', t.color]);
      else for (const m of mobs) if (t.kind === 'mobs' || m.type === t.type) out.push([m.pos.x, m.pos.y + m.def.h + 0.2, m.pos.z, m.def.n + ' ' + Math.ceil(m.hp) + 'hp', t.color]);
    }
    return out;
  }
  const marks = (pen, project) => {
    for (const [x, y, z, text, color] of targetsNow(20)) {
      const s = project(x, y, z);
      if (!s) continue;
      const css = '#' + (color ?? 0xffffff).toString(16).padStart(6, '0');
      if (tracers) { pen.strokeStyle = css; pen.lineWidth = 1; pen.beginPath(); pen.moveTo(innerWidth / 2, innerHeight / 2); pen.lineTo(s[0], s[1]); pen.stroke(); }
      if (labels) { const line = text + '  ' + Math.round(Math.hypot(x - P().x, y - P().y, z - P().z)) + 'm'; pen.font = 'bold 12px monospace'; pen.textAlign = 'center'; pen.lineWidth = 3; pen.strokeStyle = '#000'; pen.strokeText(line, s[0], s[1] - 4); pen.fillStyle = css; pen.fillText(line, s[0], s[1] - 4); }
    }
  };
  marks.active = () => (labels || tracers) && DEBUG.targets.size > 0;
  hooks.draw.push(marks);

  toggle('spawns', 'View', 'Spawn spots: mark dark places where monsters appear', () => spawns, v => { spawns = v; dark = []; darkT = 0; });
  hooks.sim.push(dt => {
    if (!spawns || (darkT -= dt) > 0) return;
    darkT = 1; dark = [];
    const px = Math.floor(P().x), py = Math.floor(P().y), pz = Math.floor(P().z);
    for (let x = px - 14; x <= px + 14; x++) for (let z = pz - 14; z <= pz + 14; z++) for (let y = py - 8; y <= py + 6; y++) {
      if (dark.length < 400 && isSolid(getBlock(x, y - 1, z)) && !getBlock(x, y, z) && !getBlock(x, y + 1, z) && baseLightAt(x + 0.5, y + 0.5, z + 0.5) < 0.3) dark.push([x, y, z]);
    }
  });
  const crosses = (pen, project) => {
    pen.strokeStyle = '#ff4d4d'; pen.lineWidth = 2; pen.beginPath();
    for (const [x, y, z] of dark) {
      const a = project(x + 0.2, y + 0.02, z + 0.2), b = project(x + 0.8, y + 0.02, z + 0.8), c = project(x + 0.8, y + 0.02, z + 0.2), d = project(x + 0.2, y + 0.02, z + 0.8);
      if (a && b && c && d) { pen.moveTo(a[0], a[1]); pen.lineTo(b[0], b[1]); pen.moveTo(c[0], c[1]); pen.lineTo(d[0], d[1]); }
    }
    pen.stroke();
  };
  crosses.active = () => spawns;
  hooks.draw.push(crosses);

  function nearestBlock(ids) {
    const want = new Set(ids); let best = null, far = Infinity;
    for (const c of chunksNear(5)) {
      const end = Math.min(c.d.length, (c.maxY + 1) * CS * CS);
      for (let i = 0; i < end; i++) if (want.has(c.d[i])) { const [x, y, z] = cellOf(c, i), d = (x - P().x) ** 2 + (y - P().y) ** 2 + (z - P().z) ** 2; if (d < far) { far = d; best = [x + 0.5, y + 0.5, z + 0.5]; } }
    }
    return best;
  }
  add('find', { group: 'Info', desc: 'Point to the nearest block or mob', usage: '<name|off>', ask: true, example: 'pig', words: () => [...Object.keys(MOBS), ...blockWords()], run: a => {
    if (!a.length || a[0] === 'off') { find = null; return say('Finder off'); }
    const word = a.join('_').toLowerCase();
    if (MOBS[word]) { find = { mob: word, label: MOBS[word].n }; return say('Finding nearest ' + find.label); }
    const ids = blockNamed(word);
    if (!ids) return warn('No mob or block called ' + a.join(' '));
    const at = nearestBlock(ids);
    if (!at) return warn('No ' + B[ids[0]].n + ' loaded nearby');
    find = { at, label: B[ids[0]].n }; say('Nearest ' + find.label + ' at ' + at.map(Math.floor).join(' '));
  } });
  const arrow = (pen, project) => {
    let at = find.at;
    if (find.mob) { let best = null, far = Infinity; for (const m of mobs) if (m.type === find.mob) { const d = m.pos.distanceTo(P()); if (d < far) { far = d; best = m; } } at = best ? [best.pos.x, best.pos.y + best.def.h / 2, best.pos.z] : null; }
    pen.font = 'bold 14px monospace'; pen.textAlign = 'center'; pen.fillStyle = '#ffd23f';
    if (!at) return pen.fillText('No ' + find.label + ' nearby', innerWidth / 2, 70);
    const dx = at[0] - P().x, dz = at[2] - P().z, bearing = Math.atan2(-dx, -dz) - player.yaw;
    pen.save(); pen.translate(innerWidth / 2, 64); pen.rotate(-bearing); pen.beginPath(); pen.moveTo(0, -20); pen.lineTo(12, 12); pen.lineTo(0, 4); pen.lineTo(-12, 12); pen.closePath(); pen.fill(); pen.restore();
    const dy = Math.round(at[1] - P().y);
    pen.fillText(find.label + '  ' + Math.round(Math.hypot(dx, dz)) + 'm' + (Math.abs(dy) > 2 ? (dy > 0 ? '  up ' : '  down ') + Math.abs(dy) : ''), innerWidth / 2, 100);
    const s = project(at[0], at[1], at[2]);
    if (s) { pen.strokeStyle = '#ffd23f'; pen.lineWidth = 2; pen.beginPath(); pen.arc(s[0], s[1], 10, 0, Math.PI * 2); pen.stroke(); }
  };
  arrow.active = () => !!find;
  hooks.draw.push(arrow);

  // ---------- map ----------
  let map = false, mapT = 0;
  const mapCanvas = document.createElement('canvas'); mapCanvas.width = mapCanvas.height = 256;
  mapCanvas.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(70vh,520px);height:min(70vh,520px);image-rendering:pixelated;border:3px solid #111;z-index:3;pointer-events:none;display:none';
  document.body.appendChild(mapCanvas);
  const colors = [];
  function colorOf(id) {
    if (colors[id]) return colors[id];
    const k = B[id].key;
    const c = /water/.test(k) ? [52, 96, 190] : /lava/.test(k) ? [230, 100, 20] : /snow|ice/.test(k) ? [230, 240, 250] : /leaves|vine|cactus/.test(k) ? [42, 105, 38] : /grass|moss|fern/.test(k) ? [95, 160, 62]
      : /sand|birch/.test(k) ? [215, 200, 140] : /log|plank|wood|door|fence/.test(k) ? [140, 105, 62] : /dirt|farmland|path|mud/.test(k) ? [130, 94, 62] : /brick|red|terracotta/.test(k) ? [165, 85, 65]
      : /flower|petal|cherry/.test(k) ? [220, 130, 170] : /stone|cobble|gravel|ore/.test(k) ? [125, 125, 128] : [150, 140, 120];
    return (colors[id] = c);
  }
  toggle('map', 'Info', 'Map: top-down view around you', () => map, v => { map = v; mapT = 0; if (!v) mapCanvas.style.display = 'none'; });
  hooks.frame.push((now, visible) => {
    if (!map) return;
    mapCanvas.style.display = visible ? 'block' : 'none';
    if (now - mapT < 400) return;
    mapT = now;
    const g = mapCanvas.getContext('2d'), img = g.createImageData(256, 256), px = Math.floor(P().x), pz = Math.floor(P().z);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      const x = px - 64 + i, z = pz - 64 + j, c = chunks.get(ck(x >> 4, z >> 4));
      let rgb = [15, 15, 20];
      if (c) { let y = Math.min(CH - 1, c.maxY); let id = 0; while (y > 0 && !(id = getBlock(x, y, z))) y--; if (id) { const k = 0.65 + Math.min(0.55, y / CH); rgb = colorOf(id).map(v => Math.min(255, v * k)); } }
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = ((j * 2 + oy) * 256 + i * 2 + ox) * 4; img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    for (const m of mobs) { const x = (m.pos.x - px + 64) * 2, z = (m.pos.z - pz + 64) * 2; g.fillStyle = m.def.hostile ? '#ff3030' : '#fff'; g.fillRect(x - 2, z - 2, 4, 4); }
    g.save(); g.translate(128, 128); g.rotate(-player.yaw); g.fillStyle = '#ffd23f'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  });

  // ---------- performance, errors, benchmark ----------
  let perf = false, last = 0;
  const frames = [];
  const perfBox = box('right:10px;top:10px');
  const graph = document.createElement('canvas'); graph.width = 240; graph.height = 60;
  const perfText = document.createElement('div'); perfBox.append(graph, perfText);
  toggle('perf', 'Info', 'Performance graph', () => perf, v => { perf = v; frames.length = 0; if (!v) perfBox.style.display = 'none'; });
  let spikes = 0, worstWhy = '';
  hooks.frame.push((now, visible) => {
    const ms = now - last; last = now;
    if (!perf || paused || !ms || ms > 2000) return;
    frames.push(ms); if (frames.length > 240) frames.shift();
    if (ms > 50) { spikes++; worstWhy = Math.round(ms) + ' ms with ' + mobs.length + ' mobs, ' + droppedItems.length + ' items' + (chunks.size && [...chunks.values()].some(c => c.dirty) ? ', chunks rebuilding' : ''); }
    if (frames.length % 8) return;
    perfBox.style.display = visible ? 'block' : 'none';
    const g = graph.getContext('2d'); g.clearRect(0, 0, 240, 60);
    frames.forEach((f, i) => { g.fillStyle = f > 50 ? '#ff4d4d' : f > 20 ? '#ffd23f' : '#3ddc97'; const h = Math.min(60, f); g.fillRect(i, 60 - h, 1, h); });
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    perfText.textContent = Math.round(1000 / avg) + ' fps  ' + avg.toFixed(1) + ' ms avg\nChunks ' + chunks.size + '  Mobs ' + mobs.length + '  Items ' + droppedItems.length + '\nDraw calls ' + renderer.info.render.calls + '\nSlow frames ' + spikes + (worstWhy ? '\nLast: ' + worstWhy : '');
  });

  const errors = [];
  const remember = m => { errors.push(String(m).slice(0, 160)); if (errors.length > 20) errors.shift(); };
  addEventListener('error', e => remember(e.message + ' @ ' + String(e.filename).split('/').pop() + ':' + e.lineno));
  addEventListener('unhandledrejection', e => remember(e.reason && e.reason.message || e.reason));
  add('errors', { group: 'Info', desc: 'Show recent script errors', run: () => { if (!errors.length) return say('No errors recorded'); for (const e of errors.slice(-8)) warn(e); } });

  let bench = null;
  add('benchmark', { group: 'Info', desc: 'Spin the view for 8 seconds and report frame rate', run: () => { bench = { t: 0, frames: [], yaw: player.yaw, last: performance.now() }; say('Benchmark running...'); } });
  hooks.sim.push(dt => {
    if (!bench) return;
    const now = performance.now(); bench.frames.push(now - bench.last); bench.last = now; bench.t += dt; player.yaw += dt * Math.PI / 4;
    if (bench.t < 8) return;
    const f = bench.frames.slice(2).sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / f.length;
    const result = { fps: Math.round(1000 / avg), low: Math.round(1000 / f[Math.floor(f.length * 0.99)]) };
    player.yaw = bench.yaw; bench = null;
    say('Average ' + result.fps + ' fps, slowest 1% ' + result.low + ' fps');
    if (store.bench) note('Last run: ' + store.bench.fps + ' fps, slowest 1% ' + store.bench.low + ' fps');
    store.bench = result; save();
  });

  hooks.reset.push(() => {
    Object.assign(me, { god: false, nofall: false, instabreak: false, reach: 0, jump: 1, gravity: 1, scale: 1 });
    if (me.noclip) { me.noclip = false; player.fly = !!world && world.mode === 'creative'; }
    if (typeof avatar !== 'undefined' && avatar && avatar.g) avatar.g.scale.setScalar(1);
    setFree(false); lapse = 0; bright = false;
    if (wire) { wire = false; for (const m of chunkMats) m.wireframe = false; }
    if (disco) { disco = false; renderer.domElement.style.filter = ''; }
    xrayClear();
    inspect = labels = tracers = spawns = map = perf = false; find = null; bench = null; trail.length = 0; cam.path = [];
    inspectBox.style.display = perfBox.style.display = mapCanvas.style.display = 'none';
  });
})();
