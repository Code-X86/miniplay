'use strict';
playerName = S.name;

// ================= ENGINE =================
ENGINE.init();   // renderer + canvas, camera, scene fog, post-processing, sky dome, shader warm-up (engine/renderer.js)


// ================= AUDIO =================
let AC = null;
function initAudio() { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
function snd(freq, dur, vol) {
  if (!AC || !S.volume) return;
  const len = Math.max(1, Math.floor(AC.sampleRate * dur)), buf = AC.createBuffer(1, len, AC.sampleRate), dd = buf.getChannelData(0);
  for (let i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const s = AC.createBufferSource(); s.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = vol * S.volume;
  s.connect(f).connect(g).connect(AC.destination); s.start();
}

// ================= WORLD HOOKS =================
function onBlockChange(x, y, z, old, id, c) {
  const lightChange = (old && B[old].light) || (id && B[id].light);
  buildMeshSoon(c);   // worker when available: no frame stall; old mesh shows until the new one lands
  const lx = x & 15, lz = z & 15;
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
    // include chunks whose first mesh is still in flight: dirty survives the stale result and forces a clean rebuild
    const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (!n) continue;
    const border = (dx === -1 ? lx === 0 : dx === 1 ? lx === 15 : true) && (dz === -1 ? lz === 0 : dz === 1 ? lz === 15 : true);
    // border neighbours only mark dirty: the streaming queue rebuilds the seam next frame (worker when enabled) instead
    // of adding a second synchronous mesh build to this edit. The edited chunk itself is already queued above.
    if (border || lightChange || (lx < 2 || lx > 13 || lz < 2 || lz > 13)) n.dirty = true;
  }
  // gravity blocks fall; plants/torches lose support
  if (!id || B[id].liquid) {
    const above = getBlock(x, y + 1, z);
    if (above && B[above].gravity) fallColumn(x, y + 1, z);
  }
  if (!id || B[id].liquid) popUnsupported(x, y, z);
  if (id && B[id].gravity) { const below = getBlock(x, y - 1, z); if (y > 0 && (!below || B[below].liquid)) fallColumn(x, y, z); }
  // water meeting lava: lava hardens (obsidian when water arrives, cobblestone when lava flows into water)
  if (isWater(id) || id === BL.lava) {
    const wet = isWater(id);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
      const nb = getBlock(x + dx, y + dy, z + dz); if (wet ? nb !== BL.lava : !isWater(nb)) continue;
      if (wet) setBlock(x + dx, y + dy, z + dz, BL.obsidian); else { setBlock(x, y, z, BL.cobble); break; }
    }
  }
  if (typeof waterNotify === 'function') waterNotify(x, y, z, old, id);
  if (typeof dimOnBlockChange === 'function') dimOnBlockChange(x, y, z, old, id);   // portals light / collapse (js/dimension.js)
}
const fallFree = (x, y, z) => { const b = getBlock(x, y, z); return !b || !!B[b].liquid; };
// an unsupported column of gravity blocks starting at y drops as a unit onto the first support below
function fallColumn(x, y, z) {
  let dst = y; while (dst > 1 && fallFree(x, dst - 1, z)) dst--;
  if (dst === y) return;
  let src = y;
  const moved = [];
  while (src < CH && B[getBlock(x, src, z)] && B[getBlock(x, src, z)].gravity) moved.push(getBlock(x, src++, z));
  for (let k = 0; k < moved.length; k++) setBlock(x, y + k, z, 0, true);
  for (let k = 0; k < moved.length; k++) setBlock(x, dst + k, z, moved[k], true);
  { const vac = []; for (let yy = Math.max(y, dst + moved.length); yy < src; yy++) vac.push(x, yy, z); popUnsupportedAll(vac); }
  const c = chunks.get(ck(x >> 4, z >> 4));
  if (c) onBlockChange(x, src - 1, z, moved[moved.length - 1], getBlock(x, src - 1, z), c); // remesh + pops a plant/torch left on top
  if (c) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { // incl. diagonal neighbours (AO/light at corners)
    if (!dx && !dz) continue; const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (n) n.dirty = true;
  }
}
function onChunkGenerated(c) {}   // hook: decor.js wraps it

// ================= CHUNK STREAMING =================
let OFFS = [];
function buildOffsets() {
  OFFS = []; const R = S.rd;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= R * R + 1) OFFS.push([dx, dz]);
  OFFS.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
}
buildOffsets();
let frameN = 0;
function updateChunks(budgetGen, budgetMesh) {
  const pcx = Math.floor(player.pos.x / CS), pcz = Math.floor(player.pos.z / CS);
  let gen = 0, built = 0;
  const t0 = performance.now(), tMax = budgetGen > 10 ? 1e9 : 6;   // in-game: stop generating once ~6 ms are spent (no hitches)
  // Options: far chunks get a simplified LOD mesh; streaming meshing can run in a Web Worker (js/meshworker.js)
  const lodOn = !!S.chunkLod, lodD = +S.lodDist || 8, useW = !!S.meshWorker && MESHW.ok;
  if (useW) budgetMesh *= 2;
  for (const [dx, dz] of OFFS) {
    const cx = pcx + dx, cz = pcz + dz, c = chunks.get(ck(cx, cz));
    const lod = lodOn && dx * dx + dz * dz > lodD * lodD;
    if (c && c.meshed && !c.dirty && !!c.lod === lod) continue;
    if (c && c.pendingSeq) continue;   // a worker job for it is in flight
    let ok = true;
    for (let nz = -1; nz <= 1; nz++) for (let nx = -1; nx <= 1; nx++) {
      if (chunks.has(ck(cx + nx, cz + nz))) continue;
      if (gen < budgetGen && (gen === 0 || performance.now() - t0 < tMax)) { genChunk(cx + nx, cz + nz); gen++; } else { ok = false; gen = budgetGen; }
    }
    if (ok && built < budgetMesh) {
      const cc = chunks.get(ck(cx, cz));
      if (!useW || !MESHW.ok) { buildMesh(cc, lod); built++; }
      else if (MESHW.submit(cc, lod)) built++; else built = budgetMesh;   // worker queue full: try again next frame
    }
    if (gen >= budgetGen && built >= budgetMesh) break;
  }
  if (++frameN % 90 === 0) for (const c of chunks.values()) {
    const d = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz));
    if ((c.meshed || c.pendingSeq) && d > S.rd + 2) { disposeMeshes(c); c.meshed = false; c.meshSeq = (c.meshSeq | 0) + 1; c.pendingSeq = 0; }
    if (d > S.rd + 12 && !c.meshed) { chunks.delete(ck(c.cx, c.cz)); lightsRev++; if (lastC === c) { lastK = -1; lastC = null; } } // edits live in world.edits, safe to drop
  }
}
function remeshAll() { for (const c of chunks.values()) if (c.meshed) c.dirty = true; }

// ================= INPUT =================
const keys = {}, mouse = { left: false, right: false, leftPressed: false };
let locked = false, playing = false, paused = true;
function lockPointer() {
  if (!playing || player.dead) return;
  initAudio();
  let p; try { p = renderer.domElement.requestPointerLock(); } catch (e) { showResumeHint(); return; }
  if (p && typeof p.catch === 'function') p.catch(() => showResumeHint()); // no user gesture / Chrome re-lock cooldown
}
function showResumeHint() {
  if (!playing || locked) return;
  let h = document.getElementById('resumehint');
  if (!h) { h = document.createElement('div'); h.id = 'resumehint'; h.style.cssText = 'color:#ff8;text-shadow:1px 1px 0 #000;margin:4px 0;font-size:14px'; h.textContent = 'Click to resume'; const pm = document.getElementById('pause'); pm.insertBefore(h, pm.children[1] || null); }
  h.style.display = 'block';
  if (activeMenu() !== 'pause' && !screen && !chatOpen && !player.dead) showMenu('pause');
}
document.addEventListener('pointerlockerror', () => showResumeHint());
addEventListener('keydown', e => {
  if (!playing) return;
  if (chatOpen) return;
  if (e.code === 'F3') { e.preventDefault(); S.showFps = !S.showFps; saveSettings(); return; }
  if (e.code === 'F5') { e.preventDefault(); viewMode = (viewMode + 1) % 3; return; }
  if (e.code === 'F1') { e.preventDefault(); document.body.classList.toggle('nohud'); return; }
  if (e.code === 'KeyE' && !paused && !player.dead) { if (screen) closeScreen(); else if (locked) openScreen('inventory'); return; }
  if (screen && e.code === 'Escape') { closeScreen(true); if (!locked && playing && !player.dead) showMenu('pause'); return; }
  if (screen && e.code.startsWith('Digit')) { // hotbar swap inside inventory, like MC
    const n = +e.code.slice(5) - 1; const hov = slotEls.find(r => r.el.matches(':hover'));
    if (hov && hov.arr && hov.kind !== 'take' && hov.kind !== 'output' && n >= 0 && n < 9) { [hov.arr[hov.i], inv.slots[n]] = [inv.slots[n], hov.arr[hov.i]]; hudDirty = true; refreshScreen(); }
    return;
  }
  if (!locked) return;
  if (e.code === 'KeyT' || e.code === 'Enter') { e.preventDefault(); openChat(); return; }
  if (e.code === 'Slash') { e.preventDefault(); openChat('/'); return; }
  keys[e.code] = true;
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5); if (n >= 1 && n <= 9) { sel = n - 1; hudDirty = true; showItemName(); } }
  if (e.code === 'KeyQ') dropHeld(e.ctrlKey);
  if (e.code === 'KeyF' && (world.mode === 'creative' || player.canFly)) { player.fly = !player.fly; player.vel.y = 0; }
  if (e.code === 'Space') {
    e.preventDefault();
    const now = performance.now();
    if ((world.mode === 'creative' || player.canFly) && !e.repeat) { if (now - lastSpaceTap < 300) { player.fly = !player.fly; player.vel.y = 0; lastSpaceTap = 0; } else lastSpaceTap = now; }
  }
  if (e.code === 'KeyW' && !e.repeat) { const now = performance.now(); if (now - lastWTap < 300) player.sprint = true; lastWTap = now; }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022 * S.sens;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - e.movementY * 0.0022 * S.sens));
});
addEventListener('mousedown', e => {
  if (!locked) return;
  if (e.button === 0) { mouse.left = true; mouse.leftPressed = true; }
  if (e.button === 2) { mouse.right = true; actionCD = 0; }
  if (e.button === 1) {
    e.preventDefault(); const h = raycast();
    if (h && world.mode === 'creative') { const id = h.id === BL.furnace_lit ? BL.furnace : h.id; const slot = inv.slots.slice(0, 9).findIndex(s => s && s.id === id); if (slot >= 0) sel = slot; else inv.slots[sel] = stack(id, 64); hudDirty = true; }
    else if (h) { const slot = inv.slots.slice(0, 9).findIndex(s => s && s.id === h.id); if (slot >= 0) { sel = slot; hudDirty = true; } }
  }
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (locked) { sel = (sel + (e.deltaY > 0 ? 1 : 8)) % 9; hudDirty = true; showItemName(); } });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked) { for (const k in keys) keys[k] = false; mouse.left = mouse.right = false; }
  if (locked && !playing) { document.exitPointerLock(); return; } // a late lock after quitting to the title
  if (!locked && playing && !screen && !chatOpen && !player.dead) { showMenu('pause'); saveWorld(true); }
  if (locked) { hideMenus(); paused = false; const h = document.getElementById('resumehint'); if (h) h.style.display = 'none'; }
});
renderer.domElement.addEventListener('click', () => { if (playing && !locked && !screen && !chatOpen && !player.dead) lockPointer(); });
let nameT;
function showItemName() {
  const s = held(), el = document.getElementById('itemname');
  el.textContent = s ? itemDef(s.id).n : ''; el.style.opacity = 1;
  clearTimeout(nameT); nameT = setTimeout(() => el.style.opacity = 0, 1500);
}

// ================= MENUS =================
const menus = ['title', 'newworld', 'pause', 'settings', 'death'];
let settingsReturn = 'title';
let menuShownAt = 0;
function showMenu(id) {
  menuShownAt = performance.now();
  for (const m of menus) document.getElementById(m).style.display = m === id ? 'flex' : 'none';
  document.getElementById('menubg').style.display = 'block';
  document.getElementById('menubg').classList.toggle('pano', !playing);
  if (id === 'title') UI.splash();
  if (id === 'pause') paused = true;
  if (id === 'title') document.getElementById('continue').style.display = hasSave() ? 'block' : 'none';
  if (id === 'settings') buildSettings();
}
function hideMenus() { for (const m of menus) document.getElementById(m).style.display = 'none'; document.getElementById('menubg').style.display = 'none'; paused = false; }
{ // dirt background for the title screen, from our own atlas
  const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').drawImage(atlas, tileX(TILE.dirt), tileY(TILE.dirt), 16, 16, 0, 0, 16, 16);
  document.documentElement.style.setProperty('--dirt', `url(${c.toDataURL()})`);
}
const $ = id => document.getElementById(id);
$('continue').onclick = () => UI.load(() => { loadSave(); startGame(); });
$('newbtn').onclick = () => { showMenu('newworld'); $('seed').value = ''; };
$('titlesettings').onclick = () => { settingsReturn = 'title'; showMenu('settings'); };
$('create').onclick = () => {
  if (hasSave() && !confirm('This will replace your current world. Continue?')) return;
  const sv = $('seed').value.trim();
  let seed = sv ? (/^-?\d+$/.test(sv) ? parseInt(sv) : [...sv].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) | 0) : (Math.random() * 1e9) | 0;
  const mode = $('mode').value;
  UI.load(() => { newWorld(seed, mode); startGame(); });
};
$('cancelnew').onclick = () => showMenu('title');
$('resume').onclick = () => lockPointer();
// clicking anywhere on the pause screen's backdrop (not a button) also resumes
$('pause').addEventListener('click', e => { if (e.target === $('pause') || e.target.id === 'resumehint') lockPointer(); });
$('menubg').addEventListener('click', () => { if (activeMenu() === 'pause') lockPointer(); });
$('pausesettings').onclick = () => { settingsReturn = 'pause'; showMenu('settings'); };
$('quit').onclick = () => { saveWorld(true); stopGame(); showMenu('title'); };
$('respawn').onclick = () => respawn();
$('deathtitle').onclick = () => { respawnState(); hideMenus(); saveWorld(true); stopGame(); showMenu('title'); };
$('settingsdone').onclick = () => { saveSettings(); showMenu(settingsReturn); };
function activeMenu() { return menus.find(m => $(m).style.display === 'flex') || null; }
// keyboard navigation for menus: Esc goes back, Enter on the new-world form creates it
addEventListener('keydown', e => {
  const lan = $('lanpanel');
  if (lan && lan.style.display === 'flex') { if (e.code === 'Escape') { e.preventDefault(); $('lanback').click(); } return; }
  const m = activeMenu(); if (!m) return;
  if (e.code === 'Escape') {
    if (m === 'settings') { e.preventDefault(); $('settingsdone').click(); }
    else if (m === 'newworld') { e.preventDefault(); showMenu('title'); }
    else if (m === 'pause' && playing && performance.now() - menuShownAt > 400) { e.preventDefault(); lockPointer(); }
  } else if (e.code === 'Enter' && m === 'newworld' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('create').click(); }
});
$('seed').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('create').click(); } else if (e.key === 'Escape') { e.preventDefault(); showMenu('title'); } });

function buildSettings() {
  const box = $('settingsbox'); box.innerHTML = '';
  const row = (label, el) => { const r = document.createElement('label'); r.className = 'srow'; const s = document.createElement('span'); s.textContent = label; r.append(s, el); box.appendChild(r); return r; };
  let sqSel = null;   // hand-tuning any setting a shader preset controls flips the preset to "Custom"
  const touched = key => { if (key !== 'shaderQuality' && SHADER_Q_KEYS.has(key) && S.shaderQuality !== 'custom') { S.shaderQuality = 'custom'; S.aqBase = 'custom'; if (sqSel) sqSel.value = 'custom'; } };
  const slider = (label, key, min, max, step, fmt, apply) => {
    const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = S[key];
    const r = row(label + ': ' + fmt(S[key]), i);
    i.oninput = () => { S[key] = +i.value; r.firstChild.textContent = label + ': ' + fmt(S[key]); touched(key); apply && apply(); saveSettings(); };
  };
  const select = (label, key, opts, apply) => {
    const s = document.createElement('select');
    for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); }
    s.value = S[key]; s.onchange = () => { S[key] = s.value; touched(key); apply && apply(); saveSettings(); };
    row(label, s); return s;
  };
  const toggle = (label, key, apply) => {
    const i = document.createElement('input'); i.type = 'checkbox'; i.checked = S[key];
    i.onchange = () => { S[key] = i.checked; touched(key); apply && apply(); saveSettings(); };
    row(label, i);
  };
  const head = t => { const h = document.createElement('div'); h.className = 'shead'; h.textContent = t; box.appendChild(h); };   // a tab
  const sub = t => { const h = document.createElement('div'); h.className = 'ssub'; h.textContent = t; box.appendChild(h); };    // a section inside a tab
  const note = t => { const n = document.createElement('div'); n.className = 'snote'; n.textContent = t; box.appendChild(n); };
  const sh = S.renderer === 'shaders';
  head('Player');
  { const i = document.createElement('input'); i.type = 'text'; i.maxLength = 16; i.value = S.name; i.onkeydown = e => e.stopPropagation(); i.onchange = () => { S.name = i.value.trim() || 'Player'; playerName = S.name; saveSettings(); if (avatar) { disposeAvatar(); buildAvatar(); } }; row('Name', i); }

  head('Graphics');
  sub('Presets');
  sqSel = select('Shader quality', 'shaderQuality', [['off', 'Off — classic fast lighting'], ['low', 'Low — shadows + bloom'], ['medium', 'Medium — + SSAO, god rays, TAA'], ['high', 'High — + reflections, GI, volumetrics (classic shader defaults)'], ['ultra', 'Ultra — 4K soft shadows, stronger glow & waves'], ['custom', 'Custom']],
    () => { const p = SHADER_Q[S.shaderQuality]; if (p) { Object.assign(S, p); S.shadowRes = +S.shadowRes; } S.aqBase = S.shaderQuality; S.aqSnap = null; buildSettings(); });
  select('Renderer', 'renderer', [['raster', 'Fast (classic lighting)'], ['shaders', 'Shaders (shadows, bloom, god rays, water)']], buildSettings);
  select('Texture detail', 'texDetail', [['enhanced', 'Enhanced (relief shading)'], ['classic', 'Classic (flat)']], () => note('Texture detail applies the next time the game is loaded.'));

  sub('Looks');
  slider('FOV', 'fov', 40, 120, 1, v => v + '°', () => { camera.fov = S.fov; camera.updateProjectionMatrix(); });
  toggle('Smooth lighting (AO)', 'ao', remeshAll);
  toggle('View bobbing', 'bob');
  if (sh) {
    toggle('Bloom', 'bloom');
    slider('Bloom strength', 'bloomStrength', 0, 1.5, 0.05, v => v.toFixed(2));
    slider('Bloom threshold', 'bloomThreshold', 0.4, 2, 0.05, v => v.toFixed(2));
    slider('Emissive glow (torches, lava, glowstone)', 'glow', 0, 2.5, 0.05, v => v.toFixed(2));
    toggle('God rays', 'godrays');
    toggle('Volumetric light shafts', 'volumetric');
    toggle('Ambient occlusion (SSAO)', 'ssao', buildSettings);
    if (S.ssao) { slider('AO strength', 'ssaoStrength', 0, 1.5, 0.05, v => v.toFixed(2)); slider('AO radius', 'ssaoRadius', 0.3, 1.5, 0.05, v => v.toFixed(2)); }
    toggle('Screen-space reflections', 'ssr');
    toggle('Screen-space GI', 'ssgi');
    toggle('Auto exposure', 'autoExposure');
    slider('Exposure', 'exposure', 0.5, 3, 0.05, v => v.toFixed(2));
    select('Tonemapper', 'tonemap', [['agx', 'AgX (natural highlights)'], ['aces', 'ACES (punchy)'], ['filmic', 'Filmic (Hable)']]);
    select('Color grade', 'grade', [['natural', 'Natural'], ['warm', 'Warm'], ['cinematic', 'Cinematic'], ['vivid', 'Vivid'], ['cool', 'Cool'], ['faded', 'Faded film'], ['noir', 'Noir (B&W)']]);
    slider('Saturation', 'saturation', 0, 2, 0.05, v => Math.round(v * 100) + '%');
    slider('Contrast', 'contrast', -0.5, 0.6, 0.05, v => (v > 0 ? '+' : '') + v.toFixed(2));
    slider('Clarity (local contrast)', 'clarity', 0, 1, 0.05, v => v.toFixed(2));
    slider('Vignette', 'vignette', 0, 2.5, 0.05, v => v ? v.toFixed(2) : 'Off');
    toggle('Night vision shift (Purkinje)', 'purkinje');
    toggle('Temporal anti-aliasing (TAA)', 'taa');
    slider('TAA sharpening', 'taaSharpen', 0, 1, 0.05, v => v.toFixed(2));
    toggle('Anti-aliasing (FXAA)', 'fxaa');
    toggle('Film grain', 'grain');
    toggle('Chromatic aberration', 'chromatic');
    toggle('Depth of field', 'dof');
    toggle('Motion blur', 'motionBlur');
    toggle('Lens flare', 'lensFlare');
    toggle('Sun veiling glare', 'sunGlare');
    toggle('Rain drops on lens', 'lensDrops');
    toggle('Damage color pulse', 'hurtPulse');
    slider('Waving leaves & grass', 'waving', 0, 2.5, 0.05, v => v ? v.toFixed(2) : 'Off');
  }

  if (sh) {
    sub('Shadows');
    select('Shadow quality', 'shadowRes', [[0, 'Off'], [1024, 'Low (1024)'], [2048, 'Medium (2048)'], [4096, 'High (4096)']].map(([v, t]) => [String(v), t]), () => { S.shadowRes = +S.shadowRes; });
    slider('Shadow distance', 'shadowDist', 32, 128, 8, v => v + ' blocks');
    slider('Shadow softness', 'shadowSoft', 0.25, 2.5, 0.05, v => v.toFixed(2));
    toggle('Cloud shadows', 'cloudShadows');
    toggle('Contact shadows', 'contactShadows');
  }

  sub('Water & Mirrors');
  if (sh) {
    toggle('Physically-based water (refraction, depth color, underwater reflections)', 'waterFancy', buildSettings);
    if (S.waterFancy) toggle('Planar sea reflections (GPU heavy)', 'waterPlanar');
    slider('Water waves', 'waterWaves', 0, 2.5, 0.05, v => v ? v.toFixed(2) : 'Flat');
    toggle('Underwater caustics', 'caustics');
    toggle('Realistic water movement (ripples when you jump in, swim or wade)', 'waterPhysics', buildSettings);
    if (S.waterPhysics) toggle('Simulate ripples on the GPU (falls back to CPU)', 'waterGpu');
  }
  toggle(sh ? 'Mirror reflections' : 'Mirror reflections (low-res)', 'mirrors', buildSettings);
  if (S.mirrors) {
    slider('Mirror resolution', 'mirrorRes', 0.25, 1, 0.05, v => Math.round(v * (sh ? 100 : 50)) + '%');
    if (sh) { slider('Mirror bounces (mirrors in mirrors)', 'mirrorDepth', 1, 3, 1, v => v); slider('Mirror planes per frame', 'mirrorPlanes', 1, 4, 1, v => v); }
  }

  sub('World & Sky');
  toggle('Fancy leaves', 'fancyLeaves', remeshAll);
  toggle('Clouds', 'clouds');
  toggle('Weather', 'weather');
  toggle('Rain puddles (fill up in rain, dry slowly)', 'puddles', buildSettings);
  if (S.puddles) slider('Puddle amount', 'puddleAmt', 0.25, 2, 0.05, v => Math.round(v * 100) + '%');
  toggle('Ambient life & sounds', 'ambient');
  if (sh) {
    slider('Atmospheric haze', 'haze', 0, 1.5, 0.05, v => v.toFixed(2));
    slider('Height fog', 'fog', 0, 1.5, 0.05, v => v.toFixed(2));
    slider('Fog layer height', 'fogHeight', 0, 30, 1, v => v + ' blocks');
  }

  sub('Optimizations');
  slider('Render distance', 'rd', 2, 16, 1, v => v + ' chunks', buildOffsets);
  select('Max FPS', 'maxFps', [['vsync', 'V-Sync (monitor refresh)'], ['30', '30'], ['60', '60'], ['120', '120'], ['144', '144'], ['240', '240'], ['360', '360'], ['500', '500'], ['1000', '1000'], ['unlimited', 'Unlimited (benchmark)']]);
  toggle('Dynamic resolution (lower the 3D resolution to hold the target FPS; HUD stays sharp)', 'dynRes', () => { PERF.reset(); buildSettings(); });
  if (S.dynRes) {
    slider('Target FPS', 'dynResTarget', 20, 144, 1, v => v + ' fps', PERF.reset);
    slider('Minimum render scale', 'dynResMin', 0.5, 1, 0.05, v => Math.round(v * 100) + '%', PERF.reset);
  }
  toggle('Auto quality (step the shader preset down / up to hold the target FPS)', 'autoQuality', () => { AQ.toggled(); buildSettings(); });
  if (S.autoQuality) slider('Auto quality target', 'aqTarget', 20, 144, 1, v => v + ' fps');
  toggle('Occlusion culling (skip chunks hidden behind terrain)', 'occlusionCulling');
  toggle('Off-thread chunk meshing (Web Worker)', 'meshWorker');
  toggle('Simplified far chunks (LOD: no plants / torches, flat lighting)', 'chunkLod', () => { remeshAll(); buildSettings(); });
  if (S.chunkLod) slider('LOD starts at', 'lodDist', 2, 16, 1, v => v + ' chunks');
  toggle('Greedy meshing (merge identical flat faces; fewer triangles)', 'greedyMesh', remeshAll);
  toggle('Instanced dropped items (one draw call per item kind)', 'instItems');
  if (sh) {
    toggle('Half-rate effects (SSAO / GI / volumetrics every other frame, reprojected)', 'fxHalfRate');
    toggle('Low-res effects (SSAO at quarter res, volumetrics at half res)', 'fxLowRes');
    select('Staggered shadows', 'shadowStagger', [['0', 'Off (terrain shadows every frame)'], ['2', 'Terrain every 2 frames'], ['4', 'Terrain every 4 frames'], ['8', 'Terrain every 8 frames']], () => { S.shadowStagger = +S.shadowStagger; });
    toggle('Cache shadow map (re-render only when something moves)', 'shadowCache');
    toggle('Cache reflections when nothing changes', 'reflCache');
  }

  sub('Debug');
  toggle('Show FPS / debug (F3)', 'showFps');
  toggle('Performance overlay (draw calls, culling, caches)', 'perfOverlay');

  head('Controls & Sound');
  slider('Mouse sensitivity', 'sens', 0.2, 3, 0.05, v => Math.round(v * 100) + '%');
  slider('Volume', 'volume', 0, 1, 0.05, v => Math.round(v * 100) + '%');
  toggle('Music', 'music');
  slider('Music volume', 'musicVolume', 0, 1, 0.05, v => Math.round(v * 100) + '%');
}

// ================= GAME START / STOP =================
function clearWorldObjects() {
  for (const c of chunks.values()) disposeMeshes(c);
  chunks.clear(); lightsRev++; lastK = -1; lastC = null;
  [...mobs].forEach(removeMob);
  for (const m of [...dyingMobs]) removeMob(m);
  for (const e of droppedItems) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); } droppedItems.length = 0;
  if (typeof ITEM_INST !== 'undefined') ITEM_INST.frame([]);
  for (const a of arrows) scene.remove(a.mesh); arrows.length = 0;
  if (typeof clearParticles === 'function') clearParticles(); else { for (const p of particles) scene.remove(p); particles.length = 0; }
  worldGen++; // invalidates pending TNT fuses etc. from the previous world
}
let worldGen = 0;
function startGame() {
  clearWorldObjects();
  currentDim = world.dim === 1 || world.dim === 2 ? world.dim : 0;   // LAN-joined worlds have no dim yet: overworld
  initPlayer();
  time = world.time ?? 0.25;
  restoreWeather(world.weather);
  if (!avatar) buildAvatar();
  playing = true;
  updateChunks(60, 30);
  dimItemStash = [];   // dropped items of other dimensions wait in the stash until we travel there (js/dimension.js)
  for (const it of world.items || []) { if (!it) continue; if ((it.d | 0) === currentDim) dropItem(it.s, it.x, it.y, it.z); else dimItemStash.push(it); }
  if (typeof dimOnStart === 'function') dimOnStart();
  hideMenus();
  chat('§e' + playerName + ' joined the game');
  chat('§7Press T to chat, E for inventory, /help for commands');
  lockPointer();
  saveWorld(true);
}
function stopGame() { playing = false; closeScreen(true); if (chatOpen) closeChat(); clearWorldObjects(); }
addEventListener('beforeunload', () => { if (playing) saveWorld(true); });

// ================= MAIN LOOP =================
let time = 0.25, dayLight = 1;
const _camQ = new THREE.Vector3();
let last = performance.now(), fps = 0, fpsAcc = 0, fpsN = 0, texT = 0;
const FRAME = { dt: 0, now: 0, time: 0, dayLight: 1, dim: 0, dimEnv: null, weather: WEATHER, underwater: false, eyeWC: null, focus: null, overlay: false };   // ENGINE.renderFrame input, reused
let titleNext = 0, titleLast = last, chatFadeT = 0, pauseLast = 0;   // menu/idle throttles
const debugEl = document.getElementById('debug'), waterEl = document.getElementById('water'), lavaEl = document.getElementById('lavaov');

// Options > Max FPS: 'vsync' = browser refresh rate (default). A number caps the frame rate; above the monitor's refresh
// (or 'unlimited') frames are driven by a MessageChannel loop instead of requestAnimationFrame - the extra frames are
// rendered but never shown, which is what makes the F3 counter read the real maximum the machine can do.
const fpsCh = new MessageChannel(); let fpsDue = 0;
fpsCh.port1.onmessage = () => fpsKick();
function fpsKick() {
  const cap = S.maxFps || 'vsync';
  if (cap === 'vsync') { requestAnimationFrame(tick); return; }
  if (document.hidden) { setTimeout(fpsKick, 250); return; }
  const lim = cap === 'unlimited' ? 0 : 1000 / +cap, now = performance.now();
  if (now >= fpsDue) { fpsDue = Math.max(fpsDue + lim, now - lim); tick(); }
  else if (fpsDue - now > 4) setTimeout(fpsKick, fpsDue - now - 3);
  else fpsCh.port2.postMessage(0);
}
function scheduleTick() {
  if ((S.maxFps || 'vsync') === 'vsync') requestAnimationFrame(tick); else fpsCh.port2.postMessage(0);
}
function tick() {
  scheduleTick();
  const now = performance.now(), rawMs = now - last, dt = Math.min(0.05, rawMs / 1000); last = now;
  PERF.tick(rawMs); AQ.tick(rawMs);
  renderer.info.reset();
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (now - chatFadeT > 100) { chatFadeT = now; fadeChat(); }   // 10 Hz is plenty for a 10 s fade
  if (document.body.classList.contains('ingame') !== playing) document.body.classList.toggle('ingame', playing);
  if (document.body.classList.contains('dead') !== !!(playing && player.dead)) document.body.classList.toggle('dead', !!(playing && player.dead));
  SHWARM.tick(!playing, now);
  if (!playing) {   // title panorama: a 30 fps cap is invisible behind the menu and saves a lot of GPU time
    if (now >= titleNext) { const tdt = Math.min(0.1, (now - titleLast) / 1000); titleLast = now; titleNext = now + 34; UI.titleFrame(tdt, now); }
    return;
  }
  const running = !paused || !!(world && world.mp); // LAN worlds keep running behind the pause menu (others are still playing)
  if (!running && now - pauseLast < 200) {   // single-player pause: redraw at 5 fps (menus are DOM; F2 still reads the last frame)
    if (hudDirty) renderHUD();
    if (typeof UIX !== 'undefined') UIX.postFrame();
    return;
  }
  if (!running) pauseLast = now;
  if (running) {
    updateChunks(3, 2);
    updatePlayer(dt, locked && !screen && !chatOpen);
    updateMobs(dt); spawnTick(dt); updateDropped(dt); updateParticles(dt); tickFurnaces(dt); updateFurnaceUI(); waterTick(dt);
    if (gameRule('doDaylightCycle')) time = (time + dt / 1200) % 1;
    if (!currentDim) updateWeather(dt, camera.position); else if (typeof dimWeatherOff === 'function') dimWeatherOff();   // no weather in the Nether / End
    if (typeof AMBIENT !== 'undefined') { if (!currentDim) AMBIENT.update(dt); else AMBIENT.points.visible = AMBIENT.wings.visible = false; }
    if (typeof dimTick === 'function') dimTick(dt);
    texT += dt; if (texT > 0.15) { texT = 0; animateTextures(now / 1000); atlasTex.needsUpdate = true; }
    if (frameN % 600 === 0) saveWorld();
  }
  if (hudDirty) renderHUD();

  // camera
  const p = player.pos, eyeY = p.y + EYE - (player.sneak ? 0.15 : 0);
  camera.rotation.set(player.pitch, player.yaw, 0);
  camera.position.set(p.x, eyeY, p.z);
  if (viewMode) {
    const back = lookDir().multiplyScalar(viewMode === 1 ? -1 : 1);
    let dist = 4;
    for (let t = 0.2; t <= 4; t += 0.1) { const q = _camQ.copy(camera.position).addScaledVector(back, t); if (isSolid(getBlock(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z)))) { dist = t - 0.3; break; } }
    camera.position.addScaledVector(back, Math.max(0.3, dist));
    if (viewMode === 2) camera.rotation.set(-player.pitch, player.yaw + Math.PI, 0);
  }
  updateAvatar(dt, viewMode !== 0);
  camera.fov = S.fov * (player.sprint ? 1.12 : 1) * (player.fly ? 1.05 : 1);
  if (typeof cameraFeel === 'function' && running && !player.dead) cameraFeel(dt);
  camera.updateProjectionMatrix();
  if (typeof UIX !== 'undefined') UIX.camHook(dt);

  // day / night (game rules); everything that turns it into pixels is ENGINE.renderFrame (engine/frame.js)
  const sunY = Math.sin(time * Math.PI * 2);
  dayLight = 0.12 + 0.88 * sstep(-0.15, 0.25, sunY);
  const DE = currentDim && typeof DIM_ENV !== 'undefined' ? DIM_ENV[currentDim] : null;   // Nether / End: fixed light, no sun or day cycle
  if (DE) dayLight = DE.day;
  const eyeId = getBlock(Math.floor(camera.position.x), Math.floor(camera.position.y), Math.floor(camera.position.z));
  const underwater = isWater(eyeId), inLavaView = eyeId === BL.lava;
  if (waterEl._on !== underwater) { waterEl._on = underwater; waterEl.style.display = underwater ? 'block' : 'none'; }   // write styles only on change
  const eyeWC = underwater ? eyeWaterMix(dt) : null;   // smoothed colour / murk of the water around the eye (blends when crossing colours)
  if (underwater) {   // screen tint follows the water's colour; muddy water is nearly opaque up close
    const k = eyeWC[4], bg = k > 0.02 ? `rgba(${eyeWC[0] * 200 | 0},${eyeWC[1] * 200 | 0},${eyeWC[2] * 200 | 0},${((0.35 + 0.45 * eyeWC[3]) * Math.min(1, k * 1.5)).toFixed(2)})` : '';
    if (waterEl._bg !== bg) { waterEl._bg = bg; waterEl.style.background = bg; }
  } else eyeMixW.n = 0;
  if (lavaEl._on !== inLavaView) { lavaEl._on = inLavaView; lavaEl.style.display = inLavaView ? 'block' : 'none'; }
  FRAME.dt = dt; FRAME.now = now; FRAME.time = time; FRAME.dayLight = dayLight; FRAME.dim = currentDim; FRAME.dimEnv = DE;
  FRAME.underwater = underwater; FRAME.eyeWC = eyeWC; FRAME.focus = player.pos;
  FRAME.overlay = viewMode === 0 && !document.body.classList.contains('nohud');   // first-person hand on top
  ENGINE.renderFrame(FRAME);
  const mode = S.renderer === 'shaders' ? 'shaders' : 'raster';

  const dbgOn = !!(S.showFps || S.perfOverlay);
  if (debugEl._on !== dbgOn) { debugEl._on = dbgOn; debugEl.style.display = dbgOn ? 'block' : 'none'; }
  if (S.perfOverlay && !S.showFps) debugEl.textContent = ENGINE.perfText(mode, fps);
  if (S.showFps) {
    const h = raycast();
    const s = currentDim && typeof dimBiomeAt === 'function' ? { b: dimBiomeAt(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) } : surface(Math.floor(p.x), Math.floor(p.z));
    debugEl.textContent = `BlockCraft  ${fps} fps  ${mode === 'shaders' ? '[shaders]' : '[raster]'}\n` +
      `XYZ: ${p.x.toFixed(2)} / ${p.y.toFixed(2)} / ${p.z.toFixed(2)}\nChunk: ${Math.floor(p.x / 16)}, ${Math.floor(p.z / 16)}  loaded: ${chunks.size}\n` +
      `Dimension: ${['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'][currentDim]}   Biome: ${s.b}   Mode: ${world.mode}\nTime: ${String(Math.floor(time * 24 + 6) % 24).padStart(2, '0')}:00   Seed: ${SEED}\n` +
      `Mobs: ${mobs.length}  Items: ${droppedItems.length}\nLooking at: ${h ? B[h.id].n + ` (${h.x}, ${h.y}, ${h.z})` : '-'}` + (S.perfOverlay ? '\n' + ENGINE.perfText(mode, fps) : '');
  }
  if (typeof UIX !== 'undefined') UIX.postFrame();
}
// performance overlay: what was drawn this frame, what culling skipped, which expensive passes were reused from cache
showMenu('title');
tick();
