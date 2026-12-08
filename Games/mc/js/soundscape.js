'use strict';
// ================= WORLD SOUNDSCAPE =================
// Positional sounds for blocks, creatures and vehicles, synthesised on first use. Everything goes through the shared
// 3D engine (js/audio.js), so walls muffle it and distance dulls it. Optional subtitles show what was heard and where.
const SOUNDS = (() => {
  const buffers = new Map();
  const TAU = Math.PI * 2;

  // build a mono buffer from a function of time; env is applied by the recipe itself
  function make(name, seconds, fn) {
    const sr = AC.sampleRate, len = Math.floor(sr * seconds), b = AC.createBuffer(1, len, sr), d = b.getChannelData(0);
    let low = 0, seed = name.length * 977;
    const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
    const soft = k => { low += (noise() - low) * k; return low; };
    let peak = 0.0001;
    for (let i = 0; i < len; i++) { d[i] = fn(i / sr, noise, soft); peak = Math.max(peak, Math.abs(d[i])); }
    const fade = Math.min(len, sr * 0.008);
    for (let i = 0; i < len; i++) d[i] *= 0.8 / peak * Math.min(1, i / fade, (len - i) / fade);
    return b;
  }
  const sine = (f, t) => Math.sin(TAU * f * t);
  const saw = (f, t) => 2 * ((f * t) % 1) - 1;
  const decay = (t, k) => Math.exp(-t * k);
  const hump = (t, len) => Math.sin(Math.PI * Math.min(1, Math.max(0, t / len)));

  const RECIPES = {
    crackle: [0.5, (t, n) => (Math.abs(n()) > 0.985 ? n() * 3 : n() * 0.04)],
    furnace: [1.1, (t, n, s) => s(0.05) * (0.7 + 0.3 * sine(7, t)) * hump(t, 1.1) + (Math.abs(n()) > 0.996 ? n() : 0)],
    lava: [0.6, (t, n, s) => sine(70 + 150 * t, t) * decay(t, 7) + s(0.08) * 0.5 * decay(t, 4)],
    water: [0.9, (t, n, s) => (n() - s(0.3)) * 0.35 * hump(t, 0.9) * (0.5 + 0.5 * sine(13 + 5 * sine(3, t), t))],
    portal: [1.8, t => (sine(88, t) + sine(133 + 6 * sine(1.7, t), t) * 0.7 + sine(221, t) * 0.25) * hump(t, 1.8)],
    rustle: [0.8, (t, n, s) => (n() - s(0.5)) * hump(t, 0.8) * (0.3 + 0.7 * Math.abs(sine(5.5, t)))],
    bell: [2.4, t => (sine(587, t) + sine(1175, t) * 0.55 * decay(t, 1) + sine(1568, t) * 0.35 * decay(t, 2) + sine(880, t) * 0.3) * decay(t, 1.7)],
    neigh: [1.1, t => saw(430 + 260 * hump(t, 1.1) + 70 * sine(17, t) * t, t) * hump(t, 1.1) * 0.6],
    hoof: [0.12, (t, n, s) => (sine(130, t) + s(0.25) * 1.4) * decay(t, 38)],
    bark: [0.34, (t, n) => (saw(300 - 260 * t, t) * 0.7 + n() * 0.3) * (hump(t, 0.12) + hump(t - 0.19, 0.12))],
    hiss: [0.7, (t, n, s) => (n() - s(0.6)) * hump(t, 0.7) * (0.7 + 0.3 * sine(31, t))],
    warble: [1.0, t => sine(180 + 120 * sine(6.5, t) + 90 * t, t) * (0.7 + 0.3 * sine(23, t)) * hump(t, 1)],
    clank: [0.4, (t, n) => (sine(196, t) + sine(523, t) * 0.6 + sine(1310, t) * 0.4 + n() * 0.2 * decay(t, 40)) * decay(t, 11)],
    roar: [2.0, (t, n, s) => (saw(62 + 26 * sine(2.1, t), t) * 0.8 + s(0.12) * 1.5 + saw(93, t) * 0.4) * hump(t, 2)],
    flap: [0.45, (t, n, s) => s(0.06) * hump(t, 0.45)],
    paddle: [0.5, (t, n, s) => (n() - s(0.2)) * decay(t, 7) * (1 - decay(t, 60))],
    heart: [0.55, t => sine(52, t) * (decay(t, 18) + (t > 0.2 ? decay(t - 0.2, 20) * 0.8 : 0))],
    wind: [1.0, (t, n, s) => s(0.09) * hump(t, 1)],
  };
  function buffer(name) {
    let b = buffers.get(name);
    if (!b) { const [len, fn] = RECIPES[name]; b = make(name, len, fn); buffers.set(name, b); }
    return b;
  }

  // ---------- subtitles ----------
  const captions = document.createElement('div'); captions.id = 'captions'; document.body.appendChild(captions);
  const shown = new Map();    // text -> {el, until}
  function caption(text, x, y, z) {
    if (!S.subtitles || !text) return;
    let arrow = '';
    if (x !== undefined) {
      const dx = x - camera.position.x, dz = z - camera.position.z;
      const right = dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw), ahead = -dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw);
      if (Math.hypot(right, ahead) > 1.5) arrow = Math.abs(right) < Math.abs(ahead) * 0.6 ? (ahead > 0 ? '▲ ' : '▼ ') : right > 0 ? '▶ ' : '◀ ';
    }
    let c = shown.get(text);
    if (!c) {
      if (shown.size >= 5) { const [oldest, first] = shown.entries().next().value; first.el.remove(); shown.delete(oldest); }
      const el = document.createElement('div'); captions.appendChild(el);
      c = { el }; shown.set(text, c);
    }
    c.el.textContent = arrow + text; c.until = performance.now() + 2600;
  }

  // sound -> [recorded set, loudness, pitch]; portal hum, heartbeat and gliding wind have no recording
  const TAKES = {
    crackle: ['fire', 1.4, 1], furnace: ['furnace', 1.2, 1], lava: ['lava', 1.2, 1], water: ['flowing', 1, 1], rustle: ['step_grass', 0.8, 0.75], bell: ['bell', 1, 1],
    hoof: ['step_stone', 1, 0.85], clank: ['step_metal', 1, 0.7], roar: ['dragon_idle', 1, 1], flap: ['throw', 1.3, 0.45], paddle: ['step_water', 1, 0.8],
  };
  const stats = {};           // plays by sound name, for diagnostics
  function play(name, x, y, z, vol, rate, label) {
    if (typeof AC === 'undefined' || !AC || !S.volume) return;
    if (x !== undefined && Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z) > 40 && name !== 'roar' && name !== 'bell') return;
    const take = TAKES[name];
    if (!take || !SFX.play(take[0], x, y, z, vol * take[1], rate ? rate * take[2] : take[2] * (0.94 + Math.random() * 0.12))) BCAUDIO.sample(buffer(name), x, y, z, vol * S.volume, rate || 0.92 + Math.random() * 0.16, 'world');
    stats[name] = (stats[name] || 0) + 1;
    caption(label, x, y, z);
  }

  // ---------- blocks ----------
  // [sound, chance per scan for each source, volume, subtitle, repeat gap in seconds]
  let emitters = null;
  function table() {
    const m = new Map();
    const add = (key, spec) => { if (BL[key] !== undefined) m.set(BL[key], spec); };
    add('torch', ['crackle', 0.5, 0.22, 'Torch crackles', 0.45]);
    add('furnace_lit', ['furnace', 1, 0.55, 'Furnace roars', 1]);
    add('fire', ['crackle', 1, 0.6, 'Fire crackles', 0.4]);
    add('lava', ['lava', 0.25, 0.6, 'Lava pops', 0.9]);
    add('nether_portal', ['portal', 1, 0.45, 'Portal hums', 1.6]);
    for (const k of ['leaves', 'spruce_leaves', 'birch_leaves', 'cherry_leaves']) add(k, ['rustle', 0.12, 0.2, 'Leaves rustle', 5]);
    return m;
  }
  const gaps = {};
  function scan() {
    emitters ||= table();
    const px = Math.floor(player.pos.x), py = Math.floor(player.pos.y), pz = Math.floor(player.pos.z);
    const found = new Map(), flowing = [];
    for (let y = py - 5; y <= py + 6; y++) for (let z = pz - 9; z <= pz + 9; z++) for (let x = px - 9; x <= px + 9; x++) {
      const id = getBlock(x, y, z);
      if (!id) continue;
      if (emitters.has(id)) { let list = found.get(emitters.get(id)[0]); if (!list) found.set(emitters.get(id)[0], list = []); list.push([x, y, z, emitters.get(id)]); }
      else if (isWater(id) && id !== BL.water && !getBlock(x, y - 1, z)) flowing.push([x, y, z]);
    }
    const now = performance.now() / 1000;
    for (const [name, list] of found) {
      const spec = list[0][3];
      if (now < (gaps[name] || 0) || Math.random() > spec[1] * Math.min(1, 0.3 + list.length * 0.2)) continue;
      // nearer sources are the likelier to be heard
      list.sort((a, b) => Math.hypot(a[0] - px, a[1] - py, a[2] - pz) - Math.hypot(b[0] - px, b[1] - py, b[2] - pz));
      const [x, y, z] = list[Math.floor(Math.random() * Math.random() * list.length)];
      gaps[name] = now + spec[4] * (0.7 + Math.random() * 0.8);
      play(name, x + 0.5, y + 0.5, z + 0.5, spec[2] * S.volBlockAmbience, 0, spec[3]);
    }
    if (flowing.length && now >= (gaps.water || 0)) {
      const [x, y, z] = flowing[Math.floor(Math.random() * flowing.length)];
      gaps.water = now + 0.6;
      play('water', x + 0.5, y + 0.5, z + 0.5, 0.5 * S.volBlockAmbience, 0, 'Water flows');
    }
  }

  // ---------- creatures ----------
  // idle call: [sound, mean seconds between, volume, subtitle]
  const CALLS = {
    dragon: ['roar', 9, 1, 'Dragon roars'],
  };
  function creatures(dt) {
    const mobVol = S.volMobs;
    for (const m of mobs) {
      const call = CALLS[m.type];
      if (call) {
        m.callT = (m.callT ?? Math.random() * call[1]) - dt;
        if (m.callT <= 0) { m.callT = call[1] * (0.5 + Math.random()); play(call[0], m.pos.x, m.pos.y + m.def.h * 0.7, m.pos.z, call[2] * mobVol, 0, call[3]); }
      }
      if (m.type === 'dragon') {
        m.beatT = (m.beatT || 0) - dt;
        if (m.beatT <= 0) { m.beatT = 1.25; play('flap', m.pos.x, m.pos.y + 1, m.pos.z, 1.1 * mobVol, 0.8, 'Wings beat'); }
      } else if (m.type === 'iron_golem' || m.type === 'horse') {
        const moved = m.lastStep ? Math.hypot(m.pos.x - m.lastStep.x, m.pos.z - m.lastStep.z) : 0;
        const stride = m.type === 'horse' ? 1.5 : 1.9;
        if (!m.lastStep) m.lastStep = m.pos.clone();
        else if (moved > stride) {
          m.lastStep.copy(m.pos);
          if (moved < stride * 4) play(m.type === 'horse' ? 'hoof' : 'clank', m.pos.x, m.pos.y, m.pos.z, (m.type === 'horse' ? 0.55 : 0.3) * S.volSteps, m.type === 'horse' ? 0 : 0.6, m.type === 'horse' ? 'Hooves' : 'Golem steps');
        }
      }
    }
  }

  // ---------- the player: boats, gliding, low health, village bell ----------
  let paddleT = 0, windT = 0, heartT = 0, lastHour = -1;
  function self(dt) {
    const boat = typeof BOATS !== 'undefined' && BOATS.riding();
    if (boat && Math.abs(boat.speed) > 1 && (paddleT -= dt) <= 0) {
      paddleT = Math.max(0.28, 1.1 - Math.abs(boat.speed) * 0.09);
      play('paddle', boat.pos.x, boat.pos.y, boat.pos.z, 0.45, 0, 'Boat splashes');
    }
    if (typeof ADVENTURE !== 'undefined' && ADVENTURE.gliding() && (windT -= dt) <= 0) {
      windT = 0.45;
      const speed = player.vel.length();
      play('wind', undefined, undefined, undefined, Math.min(0.9, speed / 36), 0.7 + speed / 45, 'Wind rushes');
    }
    if (S.heartbeat && world.mode === 'survival' && !player.dead && player.health <= 6 && (heartT -= dt) <= 0) {
      heartT = 0.55 + player.health * 0.09;
      play('heart', undefined, undefined, undefined, 0.8, 1, 'Heart pounds');
    }
    // the village bell rings at dawn and at noon
    if (world.villages && !currentDim) {
      const hour = Math.floor(time * 4);
      if (hour !== lastHour) {
        const rings = lastHour >= 0 && (hour === 0 || hour === 1);
        lastHour = hour;
        if (rings) {
          const v = VILLAGES.nearest(player.pos.x, player.pos.z, 1);
          if (v && v.dist < 90) for (let i = 0; i < 3; i++) setTimeout(() => { if (playing) play('bell', v.x + 0.5, v.h + 6, v.z - 5.5, 0.9, 1, 'Bell rings'); }, i * 900);
        }
      }
    }
  }

  let scanT = 0;
  function update(dt) {
    if (!playing || !world || !AC) return;
    if ((scanT -= dt) <= 0) { scanT = 0.4; scan(); }
    creatures(dt);
    self(dt);
  }
  const baseMobs = updateMobs;
  updateMobs = function (dt) { baseMobs(dt); update(dt); };

  const baseVoice = mobVoice;
  mobVoice = function (m, dist) {
    baseVoice(m, dist);
    if (dist < 18 && ['pig', 'cow', 'sheep', 'chicken', 'zombie', 'skeleton', 'villager', 'fox', 'wolf', 'horse', 'spider', 'enderman', 'iron_golem'].includes(m.type)) caption(m.def.n, m.pos.x, m.pos.y, m.pos.z);
  };
  setInterval(() => {
    const now = performance.now();
    for (const [text, c] of shown) if (now > c.until || !playing || !S.subtitles) { c.el.remove(); shown.delete(text); }
  }, 300);
  const baseClear = clearWorldObjects;
  clearWorldObjects = function () { for (const c of shown.values()) c.el.remove(); shown.clear(); lastHour = -1; baseClear(); };

  return { play, caption, buffer, stats, names: Object.keys(RECIPES) };
})();
