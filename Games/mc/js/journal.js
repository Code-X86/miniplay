'use strict';
// ================= ADVANCEMENTS & WAYPOINTS =================
// Goals are tracked per world. Waypoints (B to add; the last death is marked automatically) show as a light beam with a
// name and distance.
const JOURNAL = (() => {
  const has = key => countItem(itemId(key)) > 0;
  const hasAny = re => inv.slots.some(s => s && re.test(itemDef(s.id).key || ''));
  const kills = () => world.kills || {};
  const GOALS = [
    ['wood', 'Getting Wood', 'Collect a log', () => hasAny(/(^|_)log$/)],
    ['table', 'Benchmarking', 'Make a crafting table', () => has('table')],
    ['pick', 'Time to Mine', 'Own a pickaxe', () => hasAny(/_pickaxe$/)],
    ['iron', 'Acquire Hardware', 'Hold an iron ingot', () => has('iron_ingot')],
    ['diamond', 'Diamonds!', 'Hold a diamond', () => has('diamond')],
    ['bread', 'Bake Bread', 'Hold bread', () => has('bread')],
    ['hunter', 'Monster Hunter', 'Defeat a monster', () => ['zombie', 'skeleton', 'creeper', 'spider'].some(t => kills()[t])],
    ['webs', 'Arachnophobia', 'Defeat 5 spiders', () => (kills().spider || 0) >= 5],
    ['village', 'Welcome, Stranger', 'Visit a village', () => { if (!world.villages || currentDim) return false; const v = VILLAGES.nearest(player.pos.x, player.pos.z, 1); return !!v && v.dist < 24; }],
    ['trade', 'What a Deal!', 'Get an emerald', () => has('emerald')],
    ['rich', 'Merchant', 'Hold 32 emeralds', () => countItem(ITN.emerald) >= 32],
    ['sail', 'Set Sail', 'Ride a boat', () => !!BOATS.riding()],
    ['deep', 'Spelunker', 'Go below height 16', () => !currentDim && player.pos.y < 16],
    ['high', 'On Top of the World', 'Climb above height 90', () => !currentDim && player.pos.y > 90 && !player.fly],
    ['level', 'Experienced', 'Reach level 10', () => player.xpLevel >= 10],
    ['armor', 'Suit Up', 'Wear a piece of armor', () => inv.armor.some(Boolean)],
    ['nether', 'Into the Nether', 'Enter the Nether', () => currentDim === 1],
    ['end', 'The End?', 'Enter the End', () => currentDim === 2],
    ['horse', 'Giddy Up', 'Ride a horse', () => typeof HORSES !== 'undefined' && !!HORSES.riding()],
    ['enchant', 'Enchanter', 'Enchant an item', () => (world.enchCount | 0) > 0],
    ['dragon', 'Free the End', 'Slay the Ender Dragon', () => !!world.dragonDead],
    ['wolf', 'Best Friend', 'Tame a wolf', () => !!(world.pets && world.pets.length)],
    ['pearl', 'Enderman Down', 'Hold an ender pearl', () => has('ender_pearl')],
    ['glide', 'Sky\'s the Limit', 'Glide with an Elytra', () => typeof ADVENTURE !== 'undefined' && ADVENTURE.gliding()],
  ];

  // ---------- pop-ups ----------
  const popups = document.createElement('div'); popups.id = 'advpop'; document.body.appendChild(popups);
  function pop(title, text) {
    if (S.advPopups === false) return;
    const box = document.createElement('div'); box.className = 'adv';
    const b = document.createElement('b'); b.textContent = 'Advancement made!';
    const s = document.createElement('span'); s.textContent = title + ' — ' + text;
    box.append(b, s); popups.appendChild(box);
    setTimeout(() => box.remove(), 5000);
  }
  function check() {
    if (!playing || !world || player.dead) return;
    const done = world.adv || (world.adv = {});
    for (const [id, title, text, test] of GOALS) {
      if (done[id] || !test()) continue;
      done[id] = true;
      pop(title, text);
      sndc('goal', 990, 0.12, 0.3); setTimeout(() => sndc('', 1480, 0.18, 0.25), 130);
      saveWorld();
    }
  }
  setInterval(check, 1000);

  const baseDamage = damageMob;
  damageMob = function (m, amt, fromX, fromZ, byPlayer) {
    const alive = !m.dead;
    baseDamage(m, amt, fromX, fromZ, byPlayer);
    if (byPlayer && alive && m.dead) { const k = world.kills || (world.kills = {}); k[m.type] = (k[m.type] || 0) + 1; }
  };

  // ---------- waypoints ----------
  const COLORS = [0x6ad7ff, 0xffd24a, 0x8dff6a, 0xff8ad0, 0xc79bff];
  const points = () => world.waypoints || (world.waypoints = []);
  const marks = new Map();    // waypoint -> {beam, label}
  const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 96, 8, 1, true);
  const layer = document.createElement('div'); layer.id = 'waylayer'; document.body.appendChild(layer);

  function addPoint(name, death) {
    const list = points();
    if (death) { const old = list.findIndex(p => p.death); if (old >= 0) list.splice(old, 1); }
    const n = list.filter(p => !p.death).length + 1;
    const point = { n: name || 'Waypoint ' + n, x: Math.floor(player.pos.x) + 0.5, y: Math.floor(player.pos.y), z: Math.floor(player.pos.z) + 0.5, d: currentDim, death: !!death };
    list.push(point);
    if (list.length > 12) list.splice(list.findIndex(p => !p.death), 1);
    saveWorld();
    return point;
  }
  function drop(point) { const m = marks.get(point); if (!m) return; scene.remove(m.beam); m.beam.material.dispose(); m.label.remove(); marks.delete(point); }
  function mark(point, i) {
    let m = marks.get(point);
    if (m) return m;
    const color = point.death ? 0xff4a4a : COLORS[i % COLORS.length];
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    beam.position.set(point.x, point.y + 48, point.z); beam.renderOrder = 940; scene.add(beam);
    const label = document.createElement('div'); label.className = 'waylabel'; label.style.borderColor = '#' + color.toString(16).padStart(6, '0'); layer.appendChild(label);
    m = { beam, label }; marks.set(point, m);
    return m;
  }

  const v = new THREE.Vector3();
  function frame() {
    requestAnimationFrame(frame);
    const show = playing && world && S.waypointsShown !== false && !document.body.classList.contains('nohud');
    for (const m of marks.values()) m.beam.visible = show && m.beam.visible;
    layer.style.display = show ? 'block' : 'none';
    if (!show) return;
    const list = points();
    for (const point of marks.keys()) if (!list.includes(point)) drop(point);
    list.forEach((point, i) => {
      const m = mark(point, i);
      const here = point.d === currentDim;
      const dist = Math.hypot(point.x - player.pos.x, point.z - player.pos.z);
      m.beam.visible = here && dist > 3;
      v.set(point.x, point.y + 2.2, point.z).project(camera);
      const visible = here && v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.95;
      m.label.style.display = visible ? 'block' : 'none';
      if (!visible) return;
      m.label.textContent = point.n + ' · ' + Math.round(dist) + ' m';
      m.label.style.transform = 'translate(-50%,-50%) translate(' + ((v.x + 1) / 2 * innerWidth).toFixed(0) + 'px,' + ((1 - v.y) / 2 * innerHeight).toFixed(0) + 'px)';
    });
  }
  requestAnimationFrame(frame);

  const baseDie = die;
  die = function (msg) {
    if (!player.dead) addPoint('Death point', true);
    baseDie(msg);
  };
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { for (const point of [...marks.keys()]) drop(point); popups.textContent = ''; baseClear(); };
  addEventListener('keydown', e => {
    if (e.code !== 'KeyB' || e.repeat || !playing || !locked || screen || chatOpen) return;
    const p = addPoint(); chat('§a' + p.n + ' set at ' + Math.floor(p.x) + ', ' + p.y + ', ' + Math.floor(p.z));
  });

  // ---------- pause-menu screens ----------
  function render(kind) {
    const box = $('journalbox'); box.textContent = '';
    $('journaltitle').textContent = kind === 'goals' ? 'Advancements (' + Object.keys(world.adv || {}).length + ' / ' + GOALS.length + ')' : 'Waypoints';
    const row = (title, text, cls) => {
      const r = document.createElement('div'); r.className = 'wrow ' + (cls || '');
      const info = document.createElement('div'); info.className = 'winfo';
      const b = document.createElement('b'); b.textContent = title;
      const s = document.createElement('span'); s.textContent = text;
      info.append(b, s); r.appendChild(info); box.appendChild(r);
      return r;
    };
    const button = (r, label, fn) => { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = label; b.onclick = fn; r.appendChild(b); };
    if (kind === 'goals') {
      for (const [id, title, text] of GOALS) { const done = !!(world.adv || {})[id]; row((done ? '✔ ' : '○ ') + title, text, done ? 'got' : ''); }
      return;
    }
    const add = row('Mark this spot', 'Or press B while playing'); button(add, 'Add', () => { addPoint(); render('points'); });
    for (const p of points()) {
      const r = row(p.n, Math.floor(p.x) + ', ' + p.y + ', ' + Math.floor(p.z) + (p.d === 1 ? ' · Nether' : p.d === 2 ? ' · End' : ''));
      button(r, 'Rename', () => { const next = prompt('Waypoint name', p.n); if (next !== null && next.trim()) { p.n = next.trim().slice(0, 24); saveWorld(); render('points'); } });
      button(r, 'Remove', () => { points().splice(points().indexOf(p), 1); saveWorld(); render('points'); });
    }
  }
  const open = kind => { showMenu('journal'); render(kind); };
  $('advbtn').onclick = () => open('goals');
  $('waybtn').onclick = () => open('points');
  $('journalback').onclick = () => showMenu('pause');
  addEventListener('keydown', e => { if (e.code === 'Escape' && activeMenu() === 'journal') { e.preventDefault(); showMenu('pause'); } });

  return { check, addPoint, points, goals: GOALS.map(g => g[0]) };
})();
