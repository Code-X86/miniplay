'use strict';
// ================= SETTINGS =================
const DEF_SETTINGS = { rd: 8, fov: 75, sens: 1, renderer: 'shaders', shadowRes: 4096, shadowDist: 112, bloom: true, godrays: true, ssao: true, ssaoRadius: 0.7, ssaoStrength: 0.85, haze: 0.6, bloomThreshold: 1.0, bloomStrength: 0.55, autoExposure: true, exposure: 1.2, chromatic: true, grain: true, fxaa: true, ao: true, clouds: true, fancyLeaves: true, bob: true, showFps: false, maxFps: 'vsync', volume: 0.8, music: true, musicVolume: 0.5, name: 'Player', weather: true, dof: false, motionBlur: false, lensDrops: true, ambient: true, lensFlare: true, taa: true, taaSharpen: 0.25, tonemap: 'agx', grade: 'natural', purkinje: true, fog: 0.35, fogHeight: 6, volumetric: true, ssr: true, ssgi: true, cloudShadows: true, contactShadows: true, sunGlare: true, hurtPulse: true, clarity: 0.35, ssaa: 1, anamorphic: true, anamorphicStrength: 0.28,
  // shader quality preset + fine-tuning (defaults reproduce the established look)
  shaderQuality: 'ultra', texDetail: 'enhanced', saturation: 1, contrast: 0, vignette: 1, glow: 1, waterWaves: 0.55, shadowSoft: 1,
  // post / lens: film halation, dirt on the lens, bokeh aperture and manual focus
  halation: true, halationStrength: 0.32, lensDirt: true, lensDirtStrength: 0.5, bokehShape: 'hex', bokehBoost: 1, dofFocus: 0,
  ssrStrength: 1.0, ssgiStrength: 0.6, dofStrength: 1.0, motionBlurStrength: 0.5, purkinjeStrength: 0.7, waterFoam: 1,
  pointLights: true, lightFlicker: true, bounceLight: true, caveAmbient: 0.10,
  // water / mirrors / render caching
  waterFancy: true, waterPlanar: false, caustics: true, waterPhysics: false, puddles: true, puddleAmt: 1, mirrors: true, mirrorRes: 0.6, mirrorDepth: 2, mirrorPlanes: 2,
  waterHQ: true,
  audioStereo: 1, audioReverb: 0.6, audioHrtf: true,
  occlusionCulling: true, shadowCache: true, reflCache: true, perfOverlay: false,
  // optimizations (Options > Graphics > Optimizations). Defaults keep the existing look.
  dynRes: true, dynResTarget: 60, dynResMin: 0.65, autoQuality: true, aqTarget: 60, aqBase: null, aqSnap: null, fpsGovernor: 1,
  meshWorker: true, chunkLod: false, lodDist: 8, greedyMesh: false, fxHalfRate: false, fxLowRes: false, shadowStagger: 0, instItems: true, waterGpu: true };
// Options > "Shader quality": Off = the classic fast renderer; Low..Ultra = the shader pipeline with progressively heavier effects.
// 'high' matches the long-standing shader defaults, so existing players see no change unless they pick another level.
// Low..Ultra reuse SSAO, GI and volumetrics on alternate frames (fxHalfRate: the reused buffers are
// reprojected to the current camera, fx.js REPROJ) and redraw terrain shadows every 2nd frame (shadowStagger): no visible
// difference, ~0.3-0.5 ms less GPU time per frame at 4K Ultra.
const SHADER_Q = {
  off: { renderer: 'raster' },
  low: { renderer: 'shaders', shadowRes: 1024, shadowDist: 48, shadowSoft: 0.6, ssao: false, ssr: false, ssgi: false, taa: false, fxaa: true, bloom: true, bloomStrength: 0.4, godrays: false, volumetric: false, fxHalfRate: true, shadowStagger: 2,
    clarity: 0, lensFlare: false, cloudShadows: false, contactShadows: false, chromatic: false, grain: false, dof: false, motionBlur: false, waterWaves: 0.35, waterFoam: 0.5, glow: 0.8,
    waterFancy: false, waterPlanar: false, caustics: false, puddles: false, mirrorRes: 0.35, mirrorDepth: 1, mirrorPlanes: 1 },
  medium: { renderer: 'shaders', shadowRes: 2048, shadowDist: 64, shadowSoft: 0.8, ssao: true, ssaoStrength: 0.7, ssr: false, ssgi: false, taa: true, fxaa: true, bloom: true, bloomStrength: 0.5, godrays: true, volumetric: false, fxHalfRate: true, shadowStagger: 2,
    clarity: 0.2, lensFlare: true, cloudShadows: true, contactShadows: false, chromatic: true, grain: true, dof: false, motionBlur: false, waterWaves: 0.45, waterFoam: 1, glow: 1,
    waterFancy: true, waterPlanar: false, caustics: true, puddles: true, mirrorRes: 0.5, mirrorDepth: 1, mirrorPlanes: 2 },
  high: { renderer: 'shaders', shadowRes: 2048, shadowDist: 72, shadowSoft: 1, ssao: true, ssaoStrength: 0.85, ssr: true, ssgi: true, taa: true, fxaa: true, bloom: true, bloomStrength: 0.5, godrays: true, volumetric: true, fxHalfRate: true, shadowStagger: 2,
    clarity: 0.3, lensFlare: true, cloudShadows: true, contactShadows: true, chromatic: true, grain: true, dof: false, motionBlur: false, waterWaves: 0.5, waterFoam: 1, glow: 1,
    waterFancy: true, waterPlanar: false, caustics: true, puddles: true, mirrorRes: 0.6, mirrorDepth: 2, mirrorPlanes: 2 },
  ultra: { renderer: 'shaders', shadowRes: 4096, shadowDist: 112, shadowSoft: 1.3, ssao: true, ssaoStrength: 1.0, ssr: true, ssgi: true, taa: true, fxaa: true, bloom: true, bloomStrength: 0.65, godrays: true, volumetric: true, fxHalfRate: true, shadowStagger: 2,
    clarity: 0.4, lensFlare: true, cloudShadows: true, contactShadows: true, chromatic: true, grain: true, dof: false, motionBlur: false, waterWaves: 0.6, waterFoam: 1.15, glow: 1.3, ssaa: 1, anamorphic: true, anamorphicStrength: 0.35,
    waterFancy: true, waterPlanar: true, caustics: true, puddles: true, mirrorRes: 1, mirrorDepth: 3, mirrorPlanes: 4 },
};
const SHADER_Q_KEYS = new Set(Object.values(SHADER_Q).flatMap(o => Object.keys(o)));
// supersampling and anamorphic strength are renderer-wide extras, not part of a preset's identity: changing them keeps
// the selected shader preset name instead of flipping the dropdown to Custom
for (const k of ['ssaa', 'anamorphic', 'anamorphicStrength']) SHADER_Q_KEYS.delete(k);
let S = { ...DEF_SETTINGS }, _savedSettings = {};
try { _savedSettings = JSON.parse(localStorage.getItem('bc_settings') || '{}') || {}; Object.assign(S, _savedSettings); } catch (e) {}
delete S.heatHaze; delete S.waving; // removed effects: ignore them in old saved settings
try { if (!('shaderQuality' in JSON.parse(localStorage.getItem('bc_settings') || '{}'))) S.shaderQuality = S.renderer === 'raster' ? 'off' : 'ultra'; } catch (e) {}
S.shadowRes = +S.shadowRes;
for (const k of ['ptQuality', 'ptBounces', 'ptSpp', 'ptScale', 'ptTexel', 'ptDenoise']) delete S[k];   // path tracer removed: drop its old saved settings
if (S.renderer === 'path') S.renderer = 'shaders';
function saveSettings() { try { localStorage.setItem('bc_settings', JSON.stringify(S)); } catch (e) {} }
// One-time FPS-first migration: profiles saved before the adaptive-resolution pass get the governor switched on (the user can
// still turn both off in Options). New profiles already have these defaults.
if (!_savedSettings.fpsGovernor) { S.dynRes = true; S.autoQuality = true; S.dynResTarget = 60; S.dynResMin = 0.65; S.waterFancy = true; S.fpsGovernor = 1; saveSettings(); }
// One-time graphics generation upgrade (2026-11-28): existing profiles are moved onto the Ultra shader preset with
// supersampling / anamorphic bloom defaults, so the new renderer is actually visible after updating.
try {
  if (localStorage.getItem('bc_gfxgen') !== '3') {
    if (Object.keys(_savedSettings).length) {
      S.renderer = 'shaders'; S.shaderQuality = 'ultra';
      Object.assign(S, SHADER_Q.ultra); S.shadowRes = +S.shadowRes;
      S.ssaa = Math.max(1, +S.ssaa || 1);
    }
    localStorage.setItem('bc_gfxgen', '3'); saveSettings();
  }
} catch (e) {}
// One-time calm-water migration (2026-11-29): existing profiles drop to a gentle sea surface. Water waves stay adjustable.
try {
  if (localStorage.getItem('bc_watercalm') !== '1') {
    const ww = +S.waterWaves;
    S.waterWaves = isFinite(ww) ? Math.min(ww, 0.6) : 0.55;
    localStorage.setItem('bc_watercalm', '1'); saveSettings();
  }
} catch (e) {}
// One-time cleanup: a profile saved by an earlier build's locked max-quality test profile carries that profile's values
// (adaptive quality off, overlays on). Put those keys back on the defaults so the profile is no longer locked.
if (_savedSettings.testEdition) {
  for (const k of ['renderer', 'shaderQuality', 'aqBase', 'aqSnap', 'rd', 'ssaa', 'shadowRes', 'shadowDist', 'shadowSoft',
    'autoQuality', 'dynRes', 'fxHalfRate', 'shadowStagger', 'waterHQ', 'waterFancy', 'waterPlanar', 'caustics', 'waterPhysics',
    'waterWaves', 'bloom', 'bloomStrength', 'anamorphic', 'anamorphicStrength', 'halation', 'halationStrength', 'lensDirt',
    'lensDirtStrength', 'bokehShape', 'bokehBoost', 'dofFocus', 'ssao', 'ssaoStrength', 'ssr', 'ssgi', 'taa', 'fxaa',
    'godrays', 'volumetric', 'contactShadows', 'cloudShadows', 'mirrors', 'mirrorRes', 'mirrorDepth', 'mirrorPlanes', 'dof',
    'motionBlur', 'grade', 'tonemap', 'exposure', 'clarity', 'pointLights', 'lightFlicker', 'bounceLight', 'caveAmbient',
    'showFps', 'perfOverlay', 'volume']) S[k] = DEF_SETTINGS[k];
  S.shadowRes = +S.shadowRes;
}
if ('testEdition' in S) { delete S.testEdition; saveSettings(); }
playerName = S.name;

// ================= RENDERER =================
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = false;   // skip the synchronous driver info-log reads after every program link
renderer.setPixelRatio(Math.min(3, Math.min(devicePixelRatio, 1.5) * (S.ssaa || 1)));   // 1.5x is still supersampled on HiDPI; SSAA pushes it further
renderer.setSize(innerWidth, innerHeight);
renderer.domElement.id = 'game';
document.body.prepend(renderer.domElement);
renderer.info.autoReset = false;   // per-frame totals (reset at the top of tick) for the performance overlay
const camera = new THREE.PerspectiveCamera(S.fov, innerWidth / innerHeight, 0.05, 1000);
camera.rotation.order = 'YXZ';
scene.fog = new THREE.Fog(0x88bbff, 50, 100);
scene.background = new THREE.Color(0x88bbff);
FX.init(renderer);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  handCam.aspect = camera.aspect; handCam.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(3, Math.min(devicePixelRatio, 1.5) * (S.ssaa || 1)));
  renderer.setSize(innerWidth, innerHeight);
});
handCam.aspect = camera.aspect; handCam.updateProjectionMatrix();

// ================= SKY =================
function squareTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 32; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; }
// sky dome shader (js/sky.js): atmosphere, sun/moon disks, stars and volumetric clouds all in one pass
const clouds = new THREE.Object3D(); // visibility flag for the shader cloud layer
const skyMat = SKY.createMaterial();
// Draw the sky LAST among opaque objects and depth-test it: terrain/caves already wrote depth, so the expensive atmosphere +
// cloud fragment shader only runs on pixels that can actually show sky (a big saving in caves, houses and dense terrain).
skyMat.depthTest = true;
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 16), skyMat);
skyDome.renderOrder = 900; skyDome.frustumCulled = false;
for (const o of [skyDome, clouds]) { o.layers.set(3); scene.add(o); }


// ================= AUDIO =================
let AC = null;
function initAudio() {
  if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  if (AC && AC.state === 'suspended') try { AC.resume(); } catch (e) {}
  if (typeof BCAUDIO !== 'undefined') {
    BCAUDIO.ensure();
    if (BCAUDIO.warm && typeof SOUND_ASSETS !== 'undefined' && SOUND_ASSETS) for (const n of Object.keys(SOUND_ASSETS)) BCAUDIO.warm(n);
  }
}
function snd(freq, dur, vol, x, y, z) {
  if (!AC || !S.volume) return;
  if (typeof BCAUDIO !== 'undefined') { BCAUDIO.sfx(freq, dur, vol, x, y, z); return; }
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
  const cells = [];
  for (let k = 0; k < moved.length; k++) { setBlock(x, y + k, z, 0, true); cells.push([x, y + k, z, 0]); }
  for (let k = 0; k < moved.length; k++) { setBlock(x, dst + k, z, moved[k], true); cells.push([x, dst + k, z, moved[k]]); }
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
const keys = {}, mouse = { left: false, right: false, leftPressed: false, rightPressed: false };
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
  if (e.button === 2) { mouse.right = true; mouse.rightPressed = true; actionCD = 0; }
  if (e.button === 1) {
    e.preventDefault(); const h = raycast();
    if (h && world.mode === 'creative') { let id = h.id === BL.furnace_lit ? BL.furnace : h.id; if (B[id].chestDir !== undefined) id = BL.chest; const slot = inv.slots.slice(0, 9).findIndex(s => s && s.id === id); if (slot >= 0) sel = slot; else inv.slots[sel] = stack(id, 64); hudDirty = true; }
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
const menus = ['title', 'newworld', 'worlds', 'pause', 'journal', 'settings', 'death'];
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
  slider('Supersampling (render scale)', 'ssaa', 0.75, 2, 0.05, v => Math.round(v * 100) + '%', () => { try { PERF.reset(); } catch (e) {} });
  select('Texture detail', 'texDetail', [['enhanced', 'Enhanced (relief shading)'], ['classic', 'Classic (flat)']], () => note('Texture detail applies the next time the game is loaded.'));

  sub('Looks');
  slider('FOV', 'fov', 40, 120, 1, v => v + '°', () => { camera.fov = S.fov; camera.updateProjectionMatrix(); });
  toggle('Smooth lighting (AO)', 'ao', remeshAll);
  toggle('View bobbing', 'bob');
  if (sh) {
    toggle('Bloom', 'bloom', buildSettings);
    slider('Bloom strength', 'bloomStrength', 0, 1.5, 0.05, v => v.toFixed(2));
    slider('Bloom threshold', 'bloomThreshold', 0.4, 2, 0.05, v => v.toFixed(2));
    toggle('Anamorphic bloom streaks', 'anamorphic');
    slider('Anamorphic strength', 'anamorphicStrength', 0, 1, 0.02, v => v.toFixed(2));
    if (S.bloom) {
      toggle('Film halation (warm glow around highlights)', 'halation');
      if (S.halation) slider('Halation strength', 'halationStrength', 0, 1, 0.02, v => v.toFixed(2));
      toggle('Lens dirt (smudged glass on highlights)', 'lensDirt');
      if (S.lensDirt) slider('Lens dirt strength', 'lensDirtStrength', 0, 1.5, 0.05, v => v.toFixed(2));
    }
    slider('Emissive glow (torches, lava, glowstone)', 'glow', 0, 2.5, 0.05, v => v.toFixed(2));
    toggle('God rays', 'godrays');
    toggle('Volumetric light shafts', 'volumetric');
    toggle('Ambient occlusion (SSAO)', 'ssao', buildSettings);
    if (S.ssao) { slider('AO strength', 'ssaoStrength', 0, 1.5, 0.05, v => v.toFixed(2)); slider('AO radius', 'ssaoRadius', 0.3, 1.5, 0.05, v => v.toFixed(2)); }
    toggle('Screen-space reflections', 'ssr', buildSettings);
    if (S.ssr) slider('Reflection strength', 'ssrStrength', 0, 2, 0.05, v => v.toFixed(2));
    toggle('Screen-space GI', 'ssgi', buildSettings);
    if (S.ssgi) slider('GI strength', 'ssgiStrength', 0, 1.5, 0.05, v => v.toFixed(2));
    toggle('Auto exposure', 'autoExposure');
    slider('Exposure', 'exposure', 0.5, 3, 0.05, v => v.toFixed(2));
    select('Tonemapper', 'tonemap', [['agx', 'AgX (natural highlights)'], ['aces', 'ACES (punchy)'], ['filmic', 'Filmic (Hable)']]);
    select('Color grade', 'grade', [['natural', 'Natural'], ['warm', 'Warm'], ['cinematic', 'Cinematic'], ['vivid', 'Vivid'], ['cool', 'Cool'], ['faded', 'Faded film'], ['noir', 'Noir (B&W)']]);
    slider('Saturation', 'saturation', 0, 2, 0.05, v => Math.round(v * 100) + '%');
    slider('Contrast', 'contrast', -0.5, 0.6, 0.05, v => (v > 0 ? '+' : '') + v.toFixed(2));
    slider('Clarity (local contrast)', 'clarity', 0, 1, 0.05, v => v.toFixed(2));
    slider('Vignette', 'vignette', 0, 2.5, 0.05, v => v ? v.toFixed(2) : 'Off');
    toggle('Night vision shift (Purkinje)', 'purkinje', buildSettings);
    if (S.purkinje) slider('Night vision strength', 'purkinjeStrength', 0, 1.5, 0.05, v => v.toFixed(2));
    toggle('Temporal anti-aliasing (TAA)', 'taa');
    slider('TAA sharpening', 'taaSharpen', 0, 1, 0.05, v => v.toFixed(2));
    toggle('Anti-aliasing (FXAA)', 'fxaa');
    toggle('Film grain', 'grain');
    toggle('Chromatic aberration', 'chromatic');
    toggle('Depth of field', 'dof', buildSettings);
    if (S.dof) {
      slider('DOF strength', 'dofStrength', 0, 3, 0.05, v => v.toFixed(2));
      select('Bokeh aperture', 'bokehShape', [['circle', 'Circle'], ['hex', 'Hexagon (cinematic)'], ['star', 'Star']]);
      slider('Bokeh highlight boost', 'bokehBoost', 0, 3, 0.05, v => v.toFixed(2));
      slider('Focus distance', 'dofFocus', 0, 128, 1, v => v ? v + ' blocks' : 'Auto');
    }
    toggle('Motion blur', 'motionBlur', buildSettings);
    if (S.motionBlur) slider('Motion blur strength', 'motionBlurStrength', 0, 2, 0.05, v => v.toFixed(2));
    toggle('Lens flare', 'lensFlare');
    toggle('Sun veiling glare', 'sunGlare');
    toggle('Rain drops on lens', 'lensDrops');
    toggle('Damage color pulse', 'hurtPulse');
  }

  if (sh) {
    sub('Lighting');
    toggle('Real point lights (every glowing block lights nearby surfaces from its position)', 'pointLights');
    toggle('Flickering fire (torches, campfires, furnaces and lava only)', 'lightFlicker');
    toggle('Light bounce (soft indirect fill from nearby sources)', 'bounceLight');
    slider('Cave ambient (keeps deep caves readable)', 'caveAmbient', 0, 0.4, 0.01, v => v.toFixed(2));
    if (S.pointLights) note('The nearest 12 light-emitting blocks are shaded as true light sources; baked light still handles distance and walls.');
  }

  if (sh) {
    sub('Shadows');
    select('Shadow quality', 'shadowRes', [[0, 'Off'], [1024, 'Low (1024)'], [2048, 'Medium (2048)'], [4096, 'High (4096)'], [8192, 'Very high (8192)'], [16384, 'Extreme (16384)'], [32768, '32K (clamped to GPU max)']].map(([v, t]) => [String(v), t]), () => { S.shadowRes = +S.shadowRes; });
    slider('Shadow distance', 'shadowDist', 32, 128, 8, v => v + ' blocks');
    slider('Shadow softness', 'shadowSoft', 0.25, 2.5, 0.05, v => v.toFixed(2));
    toggle('Cloud shadows', 'cloudShadows');
    toggle('Contact shadows', 'contactShadows');
  }

  sub('Water & Mirrors');
  if (sh) {
    toggle('High-quality water — always on (refraction + planar reflections, ignores presets & auto quality)', 'waterHQ', buildSettings);
    if (S.waterHQ) note('High-quality water overrides the shader preset and auto quality. Turn this off to use the individual options below.');
    else {
      toggle('Physically-based water (refraction, depth color, underwater reflections)', 'waterFancy', buildSettings);
      if (S.waterFancy) toggle('Planar sea reflections (GPU heavy)', 'waterPlanar');
    }
    slider('Water waves', 'waterWaves', 0, 2.5, 0.05, v => v ? v.toFixed(2) : 'Flat');
    slider('Shore foam', 'waterFoam', 0, 2.5, 0.05, v => v ? v.toFixed(2) : 'Off');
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
  slider('Stereo width', 'audioStereo', 0, 1, 0.05, v => Math.round(v * 100) + '%', () => { try { BCAUDIO.setWidth(S.audioStereo); } catch (e) {} });
  slider('Reverb (caves, rooms)', 'audioReverb', 0, 1, 0.05, v => Math.round(v * 100) + '%');
  toggle('3D positional audio (HRTF)', 'audioHrtf');
  if (typeof OPTIONS !== 'undefined') OPTIONS.build({ head, sub, slider, toggle, select, note });
  if (typeof KEYBINDS !== 'undefined') { head('Key bindings'); KEYBINDS.rows(row); }
}

// ================= DYNAMIC RESOLUTION + AUTO QUALITY =================
// Dynamic resolution: the WebGL canvas renders at basePixelRatio * scale (HUD is HTML, so it stays sharp). It reacts fast
// when a frame is badly over budget, then creeps back up with a growing back-off so a V-Sync-capped game doesn't bounce.
// The title screen and pause menu do not drive adaptation: their frame rate is intentionally limited.
const PERF = (() => {
  let scale = 1, aqScale = 1, ema = 1000 / 60, t = 0, good = 0, wait = 2, applied = 1, appliedPR = -1;
  let skip = 0, spiked = false, warm = 0;   // frames to ignore after a resize, lone-spike filter, time since entering a world
  const base = () => Math.min(3, Math.min(devicePixelRatio, 1.5) * (S.ssaa || 1));
  function apply() {
    const want = Math.round(scale * aqScale * 100) / 100;
    const pr = Math.min(3, base() * want);
    if (Math.abs(pr - appliedPR) < 1e-4) return;
    applied = want; appliedPR = pr; renderer.setPixelRatio(pr); skip = 4;
  }
  function reset() { scale = 1; good = 0; wait = 2; t = 0; appliedPR = -1; apply(); }
  function tick(ms) {
    // one long frame (loading, a save, a resize) is not a slow GPU; only sustained slowness counts
    const spike = ms > Math.max(45, ema * 3);
    if (skip > 0) skip--; else if (!spike || spiked) ema += (Math.min(ms, 250) - ema) * 0.08;
    spiked = spike;
    if (!S.dynRes) { if (scale !== 1) { scale = 1; apply(); } return; }
    if (typeof playing !== 'undefined' && !playing) { warm = 0; if (scale !== 1) { scale = 1; apply(); } return; }   // title panorama is capped at 30 fps by design
    if (typeof paused !== 'undefined' && paused) return;                                                   // paused redraws at 5 fps by design
    if (typeof playing !== 'undefined' && playing && warm < 4000) { warm += ms; return; }                   // let a new world settle
    if ((t += ms) < 350) return; t = 0;
    const tms = 1000 / (+S.dynResTarget || 60), min = Math.max(0.5, Math.min(1, +S.dynResMin || 0.65));
    let drop = 0;
    if (ema > tms * 2.2) drop = 0.15; else if (ema > tms * 1.5) drop = 0.10; else if (ema > tms * 1.1) drop = 0.05;
    if (drop > 0 && scale > min) { scale = Math.max(min, scale - drop); if (good > 0) wait = Math.min(16, wait * 2); good = 0; apply(); }
    else if (ema < tms * 1.04 && scale < 1) { if ((good += 0.5) >= wait) { scale = ema < tms * 0.7 ? 1 : Math.min(1, scale + 0.1); good = 0; apply(); } }
    else good = 0;
  }
  return { tick, reset, apply, setAq(v) { aqScale = v; apply(); }, get scale() { return applied; }, get ms() { return ema; } };
})();
addEventListener('resize', () => PERF.apply());
// Auto quality: once a second, compare the frame rate with the target. Three slow seconds in a row step the shader preset one
// level down (then the render scale: 85%, 70%); ten good seconds step back up, never above the level the player chose.
const AQ = (() => {
  const LADDER = ['off', 'low', 'medium', 'high', 'ultra'];
  let t = 0, frames = 0, slow = 0, fine = 0, cool = 0, upWait = 10, lastUp = false, level = null;   // level: index into LADDER, or +x for scale steps below 'off'
  let baseRenderer = S.renderer;
  const baseIdx = () => { const b = S.aqBase || S.shaderQuality; return b === 'custom' ? 3 : Math.max(0, LADDER.indexOf(b)); };
  function setPreset(name) {
    const keepWater = S.waterFancy;   // the player asked for shader water: auto quality must not silently drop it
    if (name === 'custom' && S.aqSnap) Object.assign(S, S.aqSnap);
    else { const p = SHADER_Q[name]; if (p) Object.assign(S, p); }
    S.waterFancy = keepWater;
    S.shaderQuality = name; S.shadowRes = +S.shadowRes; saveSettings();
  }
  function cur() { if (level !== null) return level; const i = LADDER.indexOf(S.shaderQuality); return i < 0 ? 3 : i; }
  function step(dir) {
    if (!S.aqBase) { S.aqBase = S.shaderQuality; baseRenderer = S.renderer; }   // remember the ceiling on first adjustment
    let l = cur() + dir;   // levels below 0: -1 = 85% scale, -2 = 70% scale
    if (l < -2 || l > baseIdx()) return false;
    if (l < 0 && S.dynRes) return false;   // dynamic resolution already owns render scale: don't stack the two
    if (dir < 0 && l === 0 && baseRenderer === 'shaders') return false;   // keep shaders: never auto-switch a shader choice to raster
    if (dir < 0 && S.shaderQuality === 'custom') { S.aqBase = 'custom'; S.aqSnap = Object.fromEntries([...SHADER_Q_KEYS].map(k => [k, S[k]])); }
    level = l;
    PERF.setAq(l >= 0 ? 1 : l === -1 ? 0.85 : 0.7);
    if (l >= 0) setPreset(l === baseIdx() && S.aqBase === 'custom' ? 'custom' : LADDER[l]);
    if (typeof UIX !== 'undefined') UIX.toast('Auto quality: ' + (l >= 0 ? (S.shaderQuality === 'off' ? 'shaders off' : 'shaders ' + S.shaderQuality) : 'render scale ' + (l === -1 ? '85%' : '70%')), '⚙');
    return true;
  }
  function toggled() {
    t = frames = slow = fine = 0; cool = 2; upWait = 10; level = null;
    if (S.autoQuality) { if (!S.aqBase) S.aqBase = S.shaderQuality; baseRenderer = (SHADER_Q[S.aqBase] && SHADER_Q[S.aqBase].renderer) || S.renderer; }
    else { PERF.setAq(1); if (S.aqBase && S.aqBase !== S.shaderQuality) setPreset(S.aqBase); }
  }
  function tick(ms) {
    if (!S.autoQuality || !playing || paused) { t = frames = 0; return; }
    frames++; if ((t += ms) < 1000) return;
    const fps = frames * 1000 / t; t = frames = 0;
    if (cool > 0) { cool--; return; }
    const tgt = +S.aqTarget || 60;
    if (fps < tgt * 0.85) { fine = 0; if (++slow >= 3) { slow = 0; if (step(-1)) { cool = 3; if (lastUp) upWait = Math.min(60, upWait * 2); lastUp = false; } } }
    else if (fps >= tgt * 0.95) { slow = 0; if (++fine >= upWait) { fine = 0; if (step(1)) { cool = 3; lastUp = true; } } }
    else { slow = 0; fine = 0; }
  }
  return { tick, toggled };
})();

// ================= GAME START / STOP =================
function disposeAvatar() {
  if (!avatar) return;
  scene.remove(avatar.g);
  if (typeof killBlob === 'function') killBlob(avatar.blob);
  avatar.g.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { if (o.isSprite && m.map) m.map.dispose(); m.dispose(); } // skin textures are cached/shared: keep them
  });
  avatar = null;
}
function clearWorldObjects() {
  for (const c of chunks.values()) disposeMeshes(c);
  if (typeof MIRROR !== 'undefined' && MIRROR.reset) MIRROR.reset();   // reflection targets belong to the old world
  chunks.clear(); lightsRev++; lastK = -1; lastC = null;
  [...mobs].forEach(removeMob);
  for (const m of [...dyingMobs]) removeMob(m);
  for (const e of droppedItems) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); killBlob(e.blob); } droppedItems.length = 0;
  if (typeof ITEM_INST !== 'undefined') ITEM_INST.frame([]);
  for (const a of arrows) scene.remove(a.mesh); arrows.length = 0;
  if (typeof fishClear === 'function') fishClear();
  if (typeof clearParticles === 'function') clearParticles(); else { for (const p of particles) scene.remove(p); particles.length = 0; }
  worldGen++; // invalidates pending TNT fuses etc. from the previous world
}
let worldGen = 0;
function startGame() {
  clearWorldObjects();
  currentDim = world.dim === 1 || world.dim === 2 ? world.dim : 0;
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

// ================= SHADER WARM-UP =================
// With an empty browser shader cache (first visit, new browser or driver) the shader renderer's programs were all compiled
// on the first in-game frames, one after another: ~2.6 s frozen behind the loading screen at High (measured; a warm cache
// needs ~0.15 s). While the title screen idles they are now linked in the background instead (KHR_parallel_shader_compile):
// three builds them for clones of the real materials - same sources and defines, so the very same programs - with its
// blocking uniform query skipped. Only when the compile work happens changes; nothing that is drawn does.
// The clones are kept, not disposed (measured, fresh browser, High: a driver-cache hit still cost ~100 ms per program when
// three compiled it on first use, and variants that only appear mid-game were never warmed - first rain / snow froze the
// game 1.85 s (WET terrain + water variants), first block targeted 120 ms (outline), first block broken / item dropped /
// hit effect 100-140 ms each, first night 100 ms): three shares a program between all materials with the same cache key,
// so the real material adopts the already linked program and nothing compiles in-game. A kept program's uniform table is
// read on its first real use (linking has finished by then: no wait); the clones themselves are never drawn. Mid-game
// variants (WET both ways, outline, debris, drops, effects, hand items) are warmed alongside the start-up set.
const SHWARM = (() => {
  const gl = renderer.getContext(), P = Object.getPrototypeOf(gl);
  const ext = renderer.capabilities.isWebGL2 ? gl.getExtension('KHR_parallel_shader_compile') : null;
  let warmed = '', since = 0, pend = [], kept = [], protos = null;
  // stand-ins for materials the game only creates on first use (program keys ignore colour / texture values / blending)
  function lazyProtos() {
    if (protos) return protos;
    const L = [], o = (m, kind, hand) => { L.push([m, kind || 'mesh', !!hand]); };
    try {
      o(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'inst');                                // coloured particle cubes (batched)
      o(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      o(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }));   // additive flashes
      o(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));   // shock rings
      if (typeof blobTex !== 'undefined') o(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: false }));   // drop / mob blobs
      if (typeof entMat === 'function') { o(entMat(atlasTex, { alphaTest: 0.5 })); o(entMat(atlasTex, { alphaTest: 0.5, vc: true })); o(entMat(atlasTex, { alphaTest: 0.5, vc: true }), 0, true); }   // debris, dropped items, picked-up item in the hand
      if (typeof itemMatCube !== 'undefined') o(itemMatCube, 0, true);                         // item / block held in the hand
      if (typeof boltMat !== 'undefined') o(boltMat, 'line');                                     // lightning
      if (typeof ITEM_INST !== 'undefined' && S.instItems) o(ITEM_INST.material(), 'inst');
    } catch (e) { console.warn('shader warm-up protos', e); }
    return (protos = L);
  }
  function warm() {
    const dummy = new THREE.Scene(), dummyH = new THREE.Scene(), dummyN = new THREE.Scene(), geo = new THREE.BufferGeometry(), clones = [], keep = new Set(), prev = kept;
    try {
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3), 3));   // RGB vertex colours, as every mesh here has (vertexAlphas is in the key)
      dummy.fog = scene.fog;   // whether the drawing scene has fog is part of every program's key: world-scene materials here,
                               // full-screen passes and the half-res cloud pass (drawn in their own fogless scenes) in dummyN
      dummyH.fog = handScene.fog;   // first-person hand: drawn in its own (fogless) scene, so its keys differ
      // the stand-in has the same object kind as the real one (instancing is part of a program's key)
      // ShaderMaterial.clone() deep-copies texture uniforms (r128 cloneUniforms): point them back at the originals, so a kept
      // clone holds no Texture copy of its own (no stale atlas / canvas after a resource-pack change, nothing extra to upload)
      const add = (m, kind, g, sc = dummy) => { const c = m.clone(); clones.push(c);
        if (m.uniforms && c.uniforms !== m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture && c.uniforms[k]) c.uniforms[k].value = v; }
        sc.add(kind === 'inst' ? new THREE.InstancedMesh(g || geo, c, 1) : kind === 'line' ? new THREE.LineSegments(g || geo, c) : kind === 'points' ? new THREE.Points(g || geo, c) : kind === 'sprite' ? new THREE.Sprite(c) : new THREE.Mesh(g || geo, c)); return c; };
      const sp = S.renderer === 'shaders' ? 1 : 0, D = chunkDefineSet(sp);   // the chunk variants this renderer selects (syncChunkDefines)
      for (const wet of [D.WET, 1 - D.WET])   // the current weather's variant first, then the one rain / snow or clearing selects
        for (const m of [matWater, matOpaque, matOpaqueFar, matOpaqueG, matOpaqueGFar]) {   // biggest first
          if (m.vertexShader === GREEDY_VS && !S.greedyMesh) continue;
          const c = add(m); c.defines.SP = D.SP; c.defines.MIRRORS = D.MIRRORS; c.defines.WET = wet; c.defines.REFR = D.REFR;
        }
      if (sp) {   // shader renderer only: depth pre-pass variants (fx.js scenePass), full-screen passes, half-res cloud pass
        for (const m of [matOpaque, matOpaqueG]) if (m === matOpaque || S.greedyMesh) add(m).defines = { SP: 1, MIRRORS: 0, WET: 0, REFR: 0, FAR: 0, PREPASS: 1 };
        FX.combDefines();   // the combine pass's compile-time feature set follows the settings: warm the variant they select
        for (const m of FX.passMats) add(m, 0, null, dummyN);
        FX.skyMats().forEach((m, i) => add(m, 0, null, i ? dummy : dummyN));   // cloud pass + the sky that reads it (both night-sky variants)
      }
      add(skyMat).defines.NIGHTSKY = 1 - skyMat.defines.NIGHTSKY;   // full sky (mirrors / sea reflections) after the next dusk or dawn
      { // whatever sits hidden in the world scene until first use (block outline, crack overlay, rain, splashes, particle batches)
        const seen = new Set();
        scene.traverse(o => { const m = o.material; if (!m || Array.isArray(m) || seen.has(m) || chunkMats.includes(m)) return; seen.add(m);
          add(m, o.isInstancedMesh ? 'inst' : o.isLineSegments || o.isLine ? 'line' : o.isPoints ? 'points' : o.isSprite ? 'sprite' : 'mesh', o.isSprite ? null : o.geometry); });
        for (const [m, kind, hand] of lazyProtos()) if (hand || !seen.has(m)) add(m, kind, null, hand ? dummyH : dummy);
        seen.clear(); handScene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && !seen.has(m)) { seen.add(m); add(m, 'mesh', o.geometry, dummyH); } });
      }
      const linked = new Set();
      gl.linkProgram = p => { linked.add(p); P.linkProgram.call(gl, p); };
      gl.getProgramParameter = (p, k) => linked.has(p) ? 0 : P.getProgramParameter.call(gl, p, k);   // no blocking wait during compile
      gl.deleteProgram = p => { pend.push(p); };   // superseded keepers may still be linking: delete once done (driver cache kept)
      renderer.compile(dummy, camera); renderer.compile(dummyN, camera); renderer.compile(dummyH, handCam);
      const UC = renderer.info.programs.find(p => !linked.has(p.program)), UCtor = UC && UC.getUniforms().constructor;
      for (const c of clones) {
        const wp = renderer.properties.get(c).currentProgram;
        if (wp && linked.has(wp.program) && UCtor && !wp._warm) {   // compiled here: read the real uniform table on first real use
          let real = null; wp._warm = true; wp.getUniforms = () => real || (real = new UCtor(gl, wp.program));
          keep.add(c);
        } else if (wp && !linked.has(wp.program)) keep.add(c);   // key already in use: holding it keeps the program alive
      }
    } finally {
      // the rest, and the previous settings' keepers (released after this compile, so a program both sets need is handed over
      // instead of rebuilt; programs in use by real materials stay alive). Also runs after an error part-way: nothing leaks.
      for (const c of clones) if (!keep.has(c)) c.dispose();
      for (const c of prev) c.dispose();
      kept = [...keep];
      delete gl.linkProgram; delete gl.getProgramParameter; delete gl.deleteProgram; geo.dispose();
    }
  }
  // called every frame; warms (once per relevant settings combination) only on the title screen, after it has settled
  function tick(onTitle, now) {
    if (pend.length) pend = pend.filter(p => { if (!P.getProgramParameter.call(gl, p, ext.COMPLETION_STATUS_KHR)) return true; P.deleteProgram.call(gl, p); return false; });
    if (!onTitle || !ext || renderer.debug.checkShaderErrors || pend.length) { since = 0; return; }
    if (!since) since = now;
    if (now - since < 600) return;   // let the panorama's own programs compile first
    const sp = S.renderer === 'shaders' ? 1 : 0, D = chunkDefineSet(sp), sig = sp + '' + D.MIRRORS + D.WET + D.REFR + !!S.greedyMesh + (sp ? FX.combDefines() : '');
    if (sig === warmed) return;
    warmed = sig;
    try { warm(); } catch (e) { console.warn('shader warm-up', e); }
  }
  return { tick };
})();

// ================= MAIN LOOP =================
let time = 0.25, dayLight = 1;
const waterFog = new THREE.Color(0x1a3a9a);
const skyTopC = new THREE.Color(), skyHorC = new THREE.Color(), fxEnv = { center: new THREE.Vector3(), lightDir: new THREE.Vector3(), rayCol: new THREE.Color(), lightStrength: 1, isSun: true, underwater: false };
const _camQ = new THREE.Vector3(), _sd = new THREE.Vector3(), _lightDir = new THREE.Vector3(), _grey = new THREE.Color(), _fogW = new THREE.Color();
const tmpC = new THREE.Color();
let fogLim = 0, last = performance.now(), fps = 0, fpsAcc = 0, fpsN = 0, texT = 0, cloudDrift = 0;
let animNow = () => performance.now(), animLast = 0;   // the debug /freeze command stops this clock
let clsIngame = false, clsDead = false;   // last body classes written by tick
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
  // Body classes: keep local copies instead of asking the DOM four times a frame (every classList call crosses into the
  // browser's style machinery).
  const wantIngame = !!playing, wantDead = !!(playing && player.dead);
  if (clsIngame !== wantIngame) { clsIngame = wantIngame; document.body.classList.toggle('ingame', wantIngame); }
  if (clsDead !== wantDead) { clsDead = wantDead; document.body.classList.toggle('dead', wantDead); }
  SHWARM.tick(!playing, now);
  if (!playing) {   // title panorama: a 30 fps cap is invisible behind the menu and saves a lot of GPU time
    if (now >= titleNext) { const tdt = Math.min(0.1, (now - titleLast) / 1000); titleLast = now; titleNext = now + 34; UI.titleFrame(tdt, now); }
    return;
  }
  const running = !paused;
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
    if (typeof FARM !== 'undefined') FARM.tick(dt);
    if (typeof tickChestAnim === 'function') tickChestAnim(dt);
    if (gameRule('doDaylightCycle')) time = (time + dt / 1200) % 1;
    if (!currentDim) updateWeather(dt, camera.position); else if (typeof dimWeatherOff === 'function') dimWeatherOff();   // no weather in the Nether / End
    if (typeof AMBIENT !== 'undefined') { if (!currentDim) AMBIENT.update(dt); else AMBIENT.points.visible = AMBIENT.wings.visible = false; }
    if (typeof dimTick === 'function') dimTick(dt);
    texT += dt; if (texT > 0.15) { texT = 0; animateTextures(animNow() / 1000); atlasTex.needsUpdate = true; }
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
  // cameraFeel eases FOV itself and already rebuilds the projection: do not do it twice in the same frame. A zero-dt tick
  // (two frames in the same performance.now() quantum) makes cameraFeel return before that, so cover it here.
  if (typeof cameraFeel === 'function' && running && !player.dead) { cameraFeel(dt); if (!dt) camera.updateProjectionMatrix(); }
  else camera.updateProjectionMatrix();
  if (typeof UIX !== 'undefined') UIX.camHook(dt);
  if (typeof BCAUDIO !== 'undefined') { BCAUDIO.updateListener(camera); BCAUDIO.frame(dt); }
  if (typeof updatePointLights === 'function') updatePointLights(camera);

  // day / night
  const ang = time * Math.PI * 2, sunY = Math.sin(ang);
  dayLight = 0.12 + 0.88 * sstep(-0.15, 0.25, sunY);
  const DE = currentDim && typeof DIM_ENV !== 'undefined' ? DIM_ENV[currentDim] : null;   // Nether / End: fixed light, no sun or day cycle
  if (DE) dayLight = DE.day;
  const sd = _sd.set(Math.cos(ang), Math.sin(ang), 0.25).normalize();
  SKY.evalSRGB(1, sd.y, sd.y, skyTopC);
  SKY.evalSRGB(0.04, 0, sd.y, skyHorC); // horizon, azimuth perpendicular to the sun
  const wxPrecip = Math.max(WEATHER.rain, WEATHER.snow), wxOver = WEATHER.cloudCover * (0.4 + 0.6 * wxPrecip), wxDim = 1 - 0.7 * wxOver * Math.max(wxPrecip, WEATHER.cloudCover > 0.6 ? 0.5 : 0);
  if (wxOver > 0.01) { // overcast: desaturate & darken sky/fog toward grey
    const g = (0.3 + 0.35 * dayLight) * (1 - 0.35 * wxPrecip);
    skyTopC.lerp(_grey.setRGB(g, g, g * 1.05), 0.75 * wxOver); skyHorC.lerp(_grey.setRGB(g * 1.1, g * 1.1, g * 1.15), 0.7 * wxOver);
  }
  if (WEATHER.flash > 0) { skyTopC.offsetHSL(0, 0, 0.3 * WEATHER.flash); skyHorC.offsetHSL(0, 0, 0.25 * WEATHER.flash); }
  if (DE) { skyTopC.copy(DE.skyTop); skyHorC.copy(DE.skyHor); }
  chunkShared.uDimAmb.value.copy(DE ? DE.amb : _grey.setRGB(0, 0, 0)); chunkShared.uMinLight.value = DE ? DE.minLight : 0.045;
  skyDome.visible = !DE; if (typeof dimSkyFrame === 'function') dimSkyFrame(camera.position, animNow());
  if ('uWet' in chunkShared) chunkShared.uWet.value = WEATHER.wet;
  if ('uPuddle' in chunkShared) chunkShared.uPuddle.value = S.puddles ? Math.min(1, (WEATHER.puddle || 0) * S.puddleAmt) : 0;
  if ('uRain' in chunkShared) chunkShared.uRain.value = WEATHER.rain;
  if ('uSnow' in chunkShared) chunkShared.uSnow.value = WEATHER.snowCover;
  if ('uFlash' in chunkShared) chunkShared.uFlash.value = WEATHER.flash;
  if (typeof syncChunkDefines === 'function') syncChunkDefines();   // picks the WET shader variant when rain/snow starts or stops
  tmpC.copy(skyHorC);
  skyMat.uniforms.uTop.value.copy(skyTopC); skyMat.uniforms.uHor.value.copy(skyHorC);
  const eyeId = getBlock(Math.floor(camera.position.x), Math.floor(camera.position.y), Math.floor(camera.position.z));
  const underwater = isWater(eyeId), inLavaView = eyeId === BL.lava;
  if (waterEl._on !== underwater) { waterEl._on = underwater; waterEl.style.display = underwater ? 'block' : 'none'; }   // write styles only on change
  const eyeWC = underwater ? eyeWaterMix(dt) : null;   // smoothed colour / murk of the water around the eye (blends when crossing colours)
  if (underwater) {   // screen tint follows the water's colour; muddy water is nearly opaque up close
    const k = eyeWC[4], bg = k > 0.02 ? `rgba(${eyeWC[0] * 200 | 0},${eyeWC[1] * 200 | 0},${eyeWC[2] * 200 | 0},${((0.35 + 0.45 * eyeWC[3]) * Math.min(1, k * 1.5)).toFixed(2)})` : '';
    if (waterEl._bg !== bg) { waterEl._bg = bg; waterEl.style.background = bg; }
  } else eyeMixW.n = 0;
  if (lavaEl._on !== inLavaView) { lavaEl._on = inLavaView; lavaEl.style.display = inLavaView ? 'block' : 'none'; }
  const fogC = underwater ? _fogW.copy(waterFog).lerp(_grey.setRGB(eyeWC[0] * 0.55, eyeWC[1] * 0.55, eyeWC[2] * 0.55), 0.8 * Math.min(1, eyeWC[4] * 1.5)).multiplyScalar(dayLight) : tmpC;
  let far = S.rd * CS, near = underwater ? 1 : far * 0.6 * (1 - 0.75 * wxPrecip), ffar = underwater ? 24 * (1 - 0.8 * eyeWC[3]) : far * (1 - 0.45 * wxPrecip);
  if (underwater && eyeWC[3] > 0.3) near = 1 - 0.8 * Math.min(1, (eyeWC[3] - 0.3) * 3);
  if (DE && !underwater) { fogC.copy(DE.fog); ffar = Math.min(far, DE.fogFar); near = ffar * DE.fogNear; }
  { // streaming-aware fog: pull fog in to the nearest not-yet-meshed chunk so fresh joins/teleports show fog, not a white void
    const pcx = Math.floor(p.x / CS), pcz = Math.floor(p.z / CS);
    let edge = far;
    for (const [dx, dz] of OFFS) {
      const c = chunks.get(ck(pcx + dx, pcz + dz));
      if (c && c.meshed) continue;
      const x0 = (pcx + dx) * CS, z0 = (pcz + dz) * CS;
      const ex = Math.max(x0 - p.x, 0, p.x - x0 - CS), ez = Math.max(z0 - p.z, 0, p.z - z0 - CS);
      edge = Math.min(far, Math.hypot(ex, ez)); break;
    }
    const tgt = edge >= far * 0.7 ? far : Math.max(12, edge);   // ordinary streaming at the rim: leave fog alone (no pulsing while walking)
    // snap inward immediately (teleport), ease back outward as the ring fills in
    fogLim = !(fogLim > 0) || tgt < fogLim ? tgt : fogLim + (tgt - fogLim) * Math.min(1, dt * 1.5);
    if (fogLim < far - 0.5) { ffar = Math.min(ffar, fogLim); near = Math.min(near, ffar * 0.3); }
  }
  scene.fog.color.copy(fogC); scene.fog.near = near; scene.fog.far = ffar;
  for (const m of chunkMats) { m.uniforms.uDay.value = dayLight; m.uniforms.uFogColor.value.copy(fogC); m.uniforms.uFogNear.value = near; m.uniforms.uFogFar.value = ffar; }
  { // linear copies of the display-space colours: the terrain/water shader no longer runs pow() per pixel for fog/sky ambience
    const lin = (dst, c) => dst.setRGB(Math.pow(Math.max(c.r, 0), 2.2), Math.pow(Math.max(c.g, 0), 2.2), Math.pow(Math.max(c.b, 0), 2.2));
    lin(chunkShared.uFogColorL.value, fogC); lin(chunkShared.uSkyHorL.value, skyHorC); lin(chunkShared.uSkyTopL.value, skyTopC); lin(chunkShared.uDimAmbL.value, chunkShared.uDimAmb.value);
  }
  const anim = animNow();
  cloudDrift += Math.max(0, Math.min(0.05, (anim - animLast) / 1000)) * 1.5; animLast = anim;
  clouds.visible = S.clouds;
  skyMat.uniforms.uClouds.value = S.clouds ? 1 : 0;
  skyMat.uniforms.uDrift.value = cloudDrift;
  skyMat.uniforms.uTime.value = anim / 1000;
  skyMat.uniforms.uAng.value = ang;
  skyMat.uniforms.uCam.value.copy(camera.position);
  SKY.sunTransmittance(sd.y, skyMat.uniforms.uSunT.value);
  SKY.sunTransmittance(-sd.y, skyMat.uniforms.uMoonT.value);   // moon sits opposite the sun; same per-frame constant
  // render
  const mode = S.renderer === 'shaders' ? 'shaders' : 'raster';
  const isSun = sunY > -0.05, sunStr = sstep(-0.05, 0.2, sunY);
  const lightDir = isSun ? sd : _lightDir.copy(sd).negate();
  skyMat.uniforms.uSunDir.value.copy(sd); skyMat.uniforms.uGlow.value = mode === 'raster' ? 0.25 : 0.6; skyMat.uniforms.uHDR.value = mode === 'shaders' ? 1 : 0;
  { // the night-sky body (stars, milky way, aurora) is only compiled in while the sun is down or an eclipse is on
    const nightOn = (1 - sstep(-0.25, 0.05, sd.y)) > 0.01 || SKY.eclipse.z > 0.012 ? 1 : 0;
    if (skyMat.defines.NIGHTSKY !== nightOn) { skyMat.defines.NIGHTSKY = nightOn; skyMat.needsUpdate = true; }
  }
  skyDome.position.copy(camera.position);
  // uniforms shared by terrain and water in both renderers (the raster water-only shader path needs the lighting uniforms too)
  chunkShared.uSunDir.value.copy(lightDir);
  const warm = Math.max(0, 1 - sunY * 3);
  if (isSun && sunStr > 0.02) chunkShared.uSunCol.value.setRGB(2.6, 2.3 - warm * 0.9, 1.9 - warm * 1.3).multiplyScalar(sunStr);
  else chunkShared.uSunCol.value.setRGB(0.1, 0.13, 0.24);
  chunkShared.uSunCol.value.multiplyScalar(wxDim);
  chunkShared.uAmbCol.value.copy(skyTopC).convertSRGBToLinear().multiplyScalar(0.55 + 0.25 * sunStr).add(_grey.setRGB(0.015, 0.015, 0.03));
  if (DE) { chunkShared.uSunCol.value.setRGB(0, 0, 0); chunkShared.uAmbCol.value.copy(DE.shAmb); }
  chunkShared.uSkyTop.value.copy(skyTopC); chunkShared.uSkyHor.value.copy(skyHorC);
  chunkShared.uTime.value = anim / 1000;
  chunkShared.uShadowSoft.value = 100 * (S.shadowSoft ?? 1);
  chunkShared.uCaustics.value = (S.caustics ?? true) ? 1 : 0;
  if (typeof waterSimUpdate === 'function') waterSimUpdate(anim);
  chunkShared.uWaterWave.value = S.waterWaves ?? 1; chunkShared.uFoam.value = S.waterFoam ?? 1; chunkShared.uGlow.value = S.glow ?? 1;
  if (mode === 'shaders') {
    chunkShared.uMode.value = 1; syncChunkDefines();
    scene.background = null;
    renderer.autoClear = true;
    fxEnv.center.copy(player.pos); fxEnv.lightDir.copy(lightDir); fxEnv.lightStrength = isSun ? sunStr : 0.3;
    fxEnv.isSun = isSun; fxEnv.underwater = underwater;
    fxEnv.rayCol.setRGB(1.0, 0.85 - (1 - sunStr) * 0.3, 0.6 - (1 - sunStr) * 0.3).multiplyScalar(isSun ? 1.2 * sunStr + 0.2 : 0.25);
    fxEnv.noSun = !!DE;
    CULL.update(camera);
    if (DE) { fxEnv.lightStrength = 0; fxEnv.isSun = false; fxEnv.rayCol.setRGB(0, 0, 0); }
    FX.render(scene, camera, fxEnv);
  } else {
    chunkShared.uMode.value = 0; syncChunkDefines();
    camera.layers.enableAll();
    scene.background = underwater ? fogC : null;
    renderer.autoClear = true;
    CULL.update(camera);
    MIRROR.prepare(camera, false);
    renderer.render(scene, camera);
  }
  renderer.autoClear = false;
  if (viewMode === 0 && !document.body.classList.contains('nohud')) { renderer.clearDepth(); renderer.render(handScene, handCam); }
  renderer.autoClear = true;

  const dbgOn = !!(S.showFps || S.perfOverlay);
  if (debugEl._on !== dbgOn) { debugEl._on = dbgOn; debugEl.style.display = dbgOn ? 'block' : 'none'; }
  if (S.perfOverlay && !S.showFps) debugEl.textContent = perfText(mode);
  if (S.showFps) {
    const h = raycast();
    const s = currentDim && typeof dimBiomeAt === 'function' ? { b: dimBiomeAt(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) } : surface(Math.floor(p.x), Math.floor(p.z));
    debugEl.textContent = `BlockCraft  ${fps} fps  ${mode === 'shaders' ? '[shaders]' : '[raster]'}\n` +
      `XYZ: ${p.x.toFixed(2)} / ${p.y.toFixed(2)} / ${p.z.toFixed(2)}\nChunk: ${Math.floor(p.x / 16)}, ${Math.floor(p.z / 16)}  loaded: ${chunks.size}\n` +
      `Dimension: ${['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'][currentDim]}   Biome: ${s.b}   Mode: ${world.mode}\nTime: ${String(Math.floor(time * 24 + 6) % 24).padStart(2, '0')}:00   Seed: ${SEED}\n` +
      `Mobs: ${mobs.length}  Items: ${droppedItems.length}\nLooking at: ${h ? B[h.id].n + ` (${h.x}, ${h.y}, ${h.z})` : '-'}` + (S.perfOverlay ? '\n' + perfText(mode) : '');
  }
  if (typeof UIX !== 'undefined') UIX.postFrame();
}
// performance overlay: what was drawn this frame, what culling skipped, which expensive passes were reused from cache
function perfText(mode) {
  const i = renderer.info.render, R = RSTATS, m = R.mobAnim + R.mobSkip;
  return `${fps} fps  ${(1000 / Math.max(fps, 1)).toFixed(1)} ms  [${mode}]  render scale ${Math.round(PERF.scale * 100)}%${S.autoQuality ? '  auto quality: ' + S.shaderQuality : ''}\n` +
    `Meshing: ${S.meshWorker ? (MESHW.ok ? 'worker (' + MESHW.busy + ' in flight)' : 'main thread (worker failed)') : 'main thread'}${S.chunkLod ? '  LOD > ' + S.lodDist + ' chunks' : ''}${S.greedyMesh ? '  greedy' : ''}${S.instItems ? '  instanced items' : ''}\n` +
    `Draw calls: ${i.calls}   Triangles: ${(i.triangles / 1000).toFixed(1)}k   GPU geometries: ${renderer.info.memory.geometries}\n` +
    `Chunk meshes: ${R.meshes} (${R.hidden} fully hidden)   Sections drawn ${R.secDrawn}/${R.secTotal}  occluded ${R.secOcc}  off-frustum ${R.secFrustum}${S.occlusionCulling ? '' : '  [occlusion off]'}\n` +
    `Shadow map: ${R.shadow}  (rendered ${R.shadowR} / cached ${R.shadowC})\n` +
    `Mirrors: ${R.mirState}  planes ${R.mirPlanes}  views rendered ${R.mirR} / cached frames ${R.mirC}   Sea reflection: ${R.planar}\n` +
    `Mobs animated ${R.mobAnim}/${m} (off-screen skipped ${R.mobSkip})`;
}
showMenu('title');
tick();

// ================= FLOWING WATER =================
// Minecraft-style flow on tick-scheduled cells. Levels live in the block id (data.js WATER_LVL): water = source (0),
// water_flow_1..7 spread sideways, water_flow_8 = falling column. Only cells that get scheduled update (block edits next
// to water), so world-gen oceans stay still. A linked peer's water runs locally too; its triggering edit is synced.
const WQ = new Map(); let waterT = 0;
const wKey = (x, y, z) => x + ',' + y + ',' + z;
const waterSimOn = () => true;   // kept as a hook: decor.js fire asks whether local simulation is running
function waterSchedule(x, y, z) { if (y >= 0 && y < CH && WQ.size < 20000) WQ.set(wKey(x, y, z), [x, y, z]); }
// any change touching water wakes it and its neighbours
function waterNotify(x, y, z, old, id) {
  if (!waterSimOn()) return;
  let near = isWater(id) || isWater(old);
  if (!near) for (const [dx, dy, dz] of WN6) if (isWater(getBlock(x + dx, y + dy, z + dz))) { near = true; break; }
  if (!near) return;
  mixWake(x, y, z); for (const [dx, dy, dz] of WN6) mixWake(x + dx, y + dy, z + dz);
  waterSchedule(x, y, z); for (const [dx, dy, dz] of WN6) waterSchedule(x + dx, y + dy, z + dz);
}
const WN6 = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]], WH4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const wLoaded = (x, z) => chunks.has(ck(x >> 4, z >> 4));
// water can flow into air, non-solid plants / torches (washed away) and other flowing water
const washable = id => !id || (!B[id].liquid && (B[id].shape === 'cross' || B[id].shape === 'torch' || !!B[id].replace));
const wFlowInto = (x, y, z) => { if (y < 0 || !wLoaded(x, z)) return false; const id = getBlock(x, y, z); return washable(id) || WATER_LVL[id] > 0; };
// spreading sideways needs something to rest on (solid, or water)
const wResting = (x, y, z) => { if (y <= 0) return true; const b = getBlock(x, y - 1, z); return !(washable(b) || WATER_LVL[b] > 0); };
const wTouched = new Set();
function waterSet(x, y, z, id) {
  const old = getBlock(x, y, z); if (old === id) return;
  if (old && !isWater(old) && B[old].drop !== null && typeof dropItem === 'function') {   // washed-away plant / torch drops itself
    const dr = B[old].drop === undefined ? (B[old].item ?? old) : B[old].drop;
    if (typeof dr === 'number') dropItem({ id: dr, count: 1 }, x + 0.5, y + 0.3, z + 0.5);
  }
  const c = setBlock(x, y, z, id, true); if (!c) return;
  wTouched.add(c);
  const lx = x & 15, lz = z & 15;
  if (lx === 0 || lx === 15 || lz === 0 || lz === 15) for (const [dx, dz] of WH4) { const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (n) n.dirty = true; }
  if (isWater(id)) for (const [dx, dy, dz] of WN6) if (getBlock(x + dx, y + dy, z + dz) === BL.lava) setBlock(x + dx, y + dy, z + dz, BL.obsidian);
  if (!id) popUnsupported(x, y, z);
  waterSchedule(x, y, z); for (const [dx, dy, dz] of WN6) waterSchedule(x + dx, y + dy, z + dz);
  if (isWater(id)) mixWake(x, y, z);
}
// the level a non-source cell should have, from what feeds it (-1 = dry)
function waterWant(x, y, z) {
  if (isWater(getBlock(x, y + 1, z))) return 8;
  let best = 99, src = 0;
  for (const [dx, dz] of WH4) {
    const l = WATER_LVL[getBlock(x + dx, y, z + dz)]; if (l < 0) continue;
    if (l === 0) src++;
    if (!wResting(x + dx, y, z + dz) && l !== 0) continue;   // a cell that is still falling doesn't spread sideways
    best = Math.min(best, l === 8 ? 1 : l + 1);
  }
  if (src >= 2 && wResting(x, y, z)) return 0;             // infinite water: two sources feed a resting cell
  return best <= 7 ? best : -1;
}
// directions toward the nearest drop within 4 blocks (Minecraft-style), or all open directions when there is none
function waterDirs(x, y, z) {
  let bestD = 99, out = [];
  for (let i = 0; i < 4; i++) {
    const [dx, dz] = WH4[i]; let nx = x + dx, nz = z + dz;
    if (!wFlowInto(nx, y, nz) || WATER_LVL[getBlock(nx, y, nz)] === 0) continue;
    let d = 99;
    for (let s = 1; s <= 4; s++) {
      if (s > 1) { nx += dx; nz += dz; if (!wFlowInto(nx, y, nz)) break; }
      if (wFlowInto(nx, y - 1, nz)) { d = s; break; }
      // also look one step sideways off the straight line
      let side = false; for (const [ex, ez] of WH4) if ((ex !== -dx || ez !== -dz) && (ex || ez) && !(ex === dx && ez === dz) && wFlowInto(nx + ex, y, nz + ez) && wFlowInto(nx + ex, y - 1, nz + ez)) side = true;
      if (side) { d = s + 1; break; }
    }
    if (d < bestD) { bestD = d; out = [i]; } else if (d === bestD) out.push(i);
  }
  return out;
}
function waterUpdate(x, y, z) {
  if (!wLoaded(x, z)) return;
  let id = getBlock(x, y, z), l = WATER_LVL[id];
  if (l > 0) {                                            // flowing: re-derive level from what feeds it, dry up when nothing does
    const w = waterWant(x, y, z);
    if (w < 0) { waterSet(x, y, z, 0); return; }
    if (w !== l) { waterSet(x, y, z, waterOfLevel(w, WATER_COL[id])); if (w > l && w !== 8) return; id = getBlock(x, y, z); l = w; }
  }
  if (l < 0) return;
  // fall first
  if (y > 0 && wFlowInto(x, y - 1, z)) { if (WATER_LVL[getBlock(x, y - 1, z)] !== 8) waterSet(x, y - 1, z, waterOfLevel(8, WATER_COL[id])); if (l !== 0) return; }   // sources also spread sideways (like MC)
  const next = l === 0 || l === 8 ? 1 : l + 1;
  if (next > 7) return;
  for (const i of waterDirs(x, y, z)) {
    const nx = x + WH4[i][0], nz = z + WH4[i][1], n = getBlock(x + WH4[i][0], y, z + WH4[i][1]), nl = WATER_LVL[n];
    if (nl < 0 ? washable(n) : (nl > next && nl !== 8)) waterSet(nx, y, nz, waterOfLevel(next, WATER_COL[id]));
  }
}
// flowing water's push direction at a cell: toward lower-level neighbours (and down-slope off edges)
function waterFlowVec(x, y, z) {
  const l = WATER_LVL[getBlock(x, y, z)]; if (l < 0) return [0, 0];
  const lv = l === 8 ? 0 : l; let fx = 0, fz = 0;
  for (const [dx, dz] of WH4) {
    const nl = WATER_LVL[getBlock(x + dx, y, z + dz)];
    if (nl >= 0 && nl !== 8) { const d = nl - lv; fx += dx * d; fz += dz * d; }
    else if (nl < 0 && wFlowInto(x + dx, y, z + dz) && l > 0) { fx += dx * 2; fz += dz * 2; }
  }
  if (l === 0 && fx === 0 && fz === 0) return [0, 0];
  const n = Math.hypot(fx, fz); return n ? [fx / n * 0.15, fz / n * 0.15] : [0, 0];
}
// ---- water colour mixing: cells on a colour boundary drift to the palette colour nearest their weighted neighbourhood
// average (dyes weigh more than plain water, mud a bit more), so a splash of clean water vanishes into a muddy lake and
// dye diffuses a short way out. Local only; the changes themselves are ordinary block edits, saved and synced like flow.
// underwater view colour: trilinear blend of the water cells around the eye, eased over time -> [r, g, b, murk, colourStrength]
const eyeMixW = [0.2, 0.42, 0.8, 0, 0], eyeMixT = [0, 0, 0, 0, 0];
eyeMixW.n = 0;
function eyeWaterMix(dt) {
  const p = camera.position, fx = p.x - 0.5, fy = p.y - 0.5, fz = p.z - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const T = eyeMixT; T.fill(0); let W = 0;
  for (let j = 0; j < 8; j++) {
    const dx = j & 1, dy = j >> 2, dz = j >> 1 & 1, c = WATER_COL[getBlock(x0 + dx, y0 + dy, z0 + dz)]; if (c < 0) continue;
    const w = (dx ? fx - x0 : 1 - fx + x0) * (dy ? fy - y0 : 1 - fy + y0) * (dz ? fz - z0 : 1 - fz + z0) + 1e-4, P = WATER_PAL[c];
    T[0] += P[2][0] * w; T[1] += P[2][1] * w; T[2] += P[2][2] * w; T[3] += P[3] * w; T[4] += (c ? 1 : 0) * w; W += w;
  }
  if (!W) return eyeMixW;
  const a = eyeMixW.n ? 1 - Math.exp(-dt * 2.5) : 1; eyeMixW.n = 1;
  for (let i = 0; i < 5; i++) eyeMixW[i] += (T[i] / W - eyeMixW[i]) * a;
  return eyeMixW;
}
const MQ = new Map(), MIX_W = new Float32Array(WATER_PAL.length); let mixT = 0;
const WN26 = []; for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dy || dz) WN26.push([dx, dy, dz]);
// each cell waits MIX_DELAY seconds after being woken: fronts advance one cell layer at a time, gently and coherently
let mixClk = 0; const MIX_DELAY = 1.2;
function mixSchedule(x, y, z) { const k = wKey(x, y, z); if (y >= 0 && y < CH && MQ.size < 8000 && !MQ.has(k)) MQ.set(k, [x, y, z, mixClk + MIX_DELAY]); }
function mixWake(x, y, z) {
  if (!waterSimOn()) return;
  const c = WATER_COL[getBlock(x, y, z)]; if (c < 0) return;
  for (const [dx, dy, dz] of WN26) { const n = WATER_COL[getBlock(x + dx, y + dy, z + dz)]; if (n >= 0 && n !== c) { mixSchedule(x, y, z); return; } }
}
const wPalD = (c, r, g, b, m) => { const P = WATER_PAL[c], q = P[2]; return (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2 + 0.5 * (P[3] - m) ** 2; };
function mixUpdate(x, y, z) {
  if (!wLoaded(x, z)) return false;
  const id = getBlock(x, y, z), c = WATER_COL[id]; if (c < 0) return false;
  const cw = MIX_W; cw.fill(0); cw[c] = WATER_PAL[c][4] * 2;
  const P = WATER_PAL[c]; let W = P[4] * 2, r = P[2][0] * W, g = P[2][1] * W, b = P[2][2] * W, m = P[3] * W, diff = false, allow = 31 | 1 << c;
  for (const [dx, dy, dz] of WN26) {   // whole 3x3x3 neighbourhood: small patches lose to the body around them, straight fronts hold
    const nc = WATER_COL[getBlock(x + dx, y + dy, z + dz)]; if (nc < 0) continue;
    if (nc !== c) { diff = true; allow |= 1 << nc; }   // only colours actually present (or natural ones) can result: clean + mud never turns blue dye
    const Q = WATER_PAL[nc], q = Q[4]; W += q; cw[nc] += q; r += Q[2][0] * q; g += Q[2][1] * q; b += Q[2][2] * q; m += Q[3] * q;
  }
  if (!diff) return false;
  r /= W; g /= W; b /= W; m /= W;
  let t = -1;
  for (let k = 0; k < cw.length; k++) if (k !== c && cw[k] > 2 * cw[c] && (t < 0 || cw[k] > cw[t])) t = k;   // swamped by one colour: absorbed
  // deterministic (no coin flips -> no scattered checkerboard): absorption is a weighted majority vote, which rounds fronts
  // off and eats lone specks; the front creeps one layer per mix tick. The mesher / shader blend the remaining hard edge.
  if (t < 0) t = waterNearest(r, g, b, m, allow);
  else { waterSet(x, y, z, waterOfLevel(WATER_LVL[id], t)); for (const [dx, dy, dz] of WN26) if (isWater(getBlock(x + dx, y + dy, z + dz))) mixSchedule(x + dx, y + dy, z + dz); return true; }
  if (t === c || wPalD(t, r, g, b, m) > 0.8 * wPalD(c, r, g, b, m)) return false;   // hysteresis: no flicker on a settled boundary
  if (cw[t] > 0 && cw[t] <= cw[c]) return false;   // a colour already here only takes over where it outweighs this one (dye can't flood a lake)
  let same = 0; for (const [dx, dy, dz] of WN6) if (WATER_COL[getBlock(x + dx, y + dy, z + dz)] === c) same++;
  if (same >= 5) return false;   // blend colours only form right on the front (a coherent band), never as specks inside a body
  waterSet(x, y, z, waterOfLevel(WATER_LVL[id], t));
  for (const [dx, dy, dz] of WN26) if (isWater(getBlock(x + dx, y + dy, z + dz))) mixSchedule(x + dx, y + dy, z + dz);
  return true;
}
// dye used on water: flood-fill tint (radius 3, 48 cells max) of the water body around the clicked cell
function dyeWater(x0, y0, z0, c) {
  const seen = new Set([wKey(x0, y0, z0)]), q = [[x0, y0, z0]]; let n = 0;
  while (q.length && n < 48) {
    const [x, y, z] = q.shift(), id = getBlock(x, y, z); if (!isWater(id)) continue;
    if (WATER_COL[id] !== c) { const ch = setBlock(x, y, z, waterOfLevel(WATER_LVL[id], c), true); if (ch) { wTouched.add(ch); n++; } }
    for (const [dx, dy, dz] of WN6) {
      const nx = x + dx, ny = y + dy, nz = z + dz, k = wKey(nx, ny, nz);
      if (seen.has(k) || (nx - x0) ** 2 + (ny - y0) ** 2 + (nz - z0) ** 2 > 9) continue;
      seen.add(k); if (isWater(getBlock(nx, ny, nz))) q.push([nx, ny, nz]);
    }
  }
  for (const k of seen) { const [x, y, z] = k.split(',').map(Number); mixWake(x, y, z); }
  wFlushMeshes();
  return n > 0;
}
function wFlushMeshes() {
  for (const c of wTouched) {
    c.dirty = true;   // deferred to the streaming queue so the water tick never meshes synchronously
    for (const [dx, dz] of WH4) { const n = chunks.get(ck(c.cx + dx, c.cz + dz)); if (n) n.dirty = true; }
  }
  wTouched.clear();
}
function mixTick(dt) {
  if ((mixT += dt) < 0.3 || !MQ.size) return; mixClk += mixT; mixT = 0;
  if (!waterSimOn()) { MQ.clear(); return; }
  const lim = 40;   // local block-edit budget per mix tick (no server rate limit any more)
  const batch = []; for (const [k, v] of MQ) { if (v[3] > mixClk) continue; batch.push(v); MQ.delete(k); if (batch.length >= 300) break; }
  let n = 0;
  for (let i = 0; i < batch.length; i++) {
    if (n >= lim) { for (let j = i; j < batch.length; j++) { const v = batch[j]; MQ.set(wKey(v[0], v[1], v[2]), v); } break; }
    if (mixUpdate(batch[i][0], batch[i][1], batch[i][2])) n++;
  }
  if (n) wFlushMeshes();
}
function waterTick(dt) {
  mixTick(dt);
  if ((waterT += dt) < 0.25) return; waterT = 0;
  if (!gameRule('waterFlow')) return;   // /gamerule waterFlow false: water stays put (queue kept for later)
  if (!WQ.size || !waterSimOn()) { if (!waterSimOn()) WQ.clear(); return; }
  const batch = []; for (const [k, v] of WQ) { batch.push(v); WQ.delete(k); if (batch.length >= 600) break; }
  for (const [x, y, z] of batch) waterUpdate(x, y, z);
  for (const c of wTouched) c.dirty = true;   // rebuilt by the streaming queue next frame
  wTouched.clear();
}
