'use strict';
// ================= UI: title panorama, menu juice, settings tabs, loading screen =================
const UI = (() => {
  const PANO_SEED = 20240611, R = 6;
  let wxSaved = null;
  function clearSky() { // fair weather behind the menus: no rain/mist/haze, light clouds
    if (typeof WEATHER === 'undefined') return;
    Object.assign(WEATHER, { rain: 0, snow: 0, thunder: 0, flash: 0, cloudCover: 0, wet: 0, snowCover: 0, puddle: 0, state: 'clear', timer: 300, cold: false, mist: 0, dust: 0, blizzard: 0, fogBoost: 0 });
    try { weatherForceSnow = false; } catch (e) {}
  }
  let panoWorld = null, panoCam = null, panoC = null, yaw = 0, fadeIn = 0;
  const q = [];

  function initPano() {
    if (typeof clearWorldObjects === 'function') clearWorldObjects();
    panoWorld = { seed: PANO_SEED, mode: 'creative', edits: {}, containers: {}, player: null, time: 0.03, mobs: [], items: [] };
    world = panoWorld; SEED = PANO_SEED;
    if (!wxSaved && typeof WEATHER !== 'undefined') wxSaved = { W: { ...WEATHER }, fs: typeof weatherForceSnow !== 'undefined' ? weatherForceSnow : false };
    clearSky();
    // pick the most scenic spot: temperate biome (forest/plains/cherry), close to water, with relief
    const GOOD = { forest: 14, birch_forest: 14, cherry: 16, plains: 10, swamp: 2, beach: 4, ocean: 2, river: 6, mountain: 4 };
    const bio = (x, z) => { try { return surface(x, z).b; } catch (e) { return 'plains'; } };
    let best = null;
    for (let z = -256; z <= 256; z += 16) for (let x = -256; x <= 256; x += 16) {
      const h = heightAt(x, z); if (h < SEA + 3 || h > SEA + 34) continue;
      const b0 = bio(x, z); if (!(b0 in GOOD) || b0 === 'ocean' || b0 === 'beach') continue;
      let water = 0, rel = 0, land = 0, bs = GOOD[b0] * 1.5;
      for (let a = 0; a < 8; a++) for (const r of [20, 44]) {
        const px = x + Math.round(Math.cos(a * 0.785) * r), pz = z + Math.round(Math.sin(a * 0.785) * r);
        const hh = heightAt(px, pz);
        if (hh < SEA) water++; else land++; rel += Math.abs(hh - h);
        const b = bio(px, pz); bs += b in GOOD ? GOOD[b] * 0.25 : -6;
      }
      const score = (water > 1 && water < 7 ? 25 : water ? 8 : 0) + land * 1.2 + Math.min(rel / 4, 30) - Math.abs(h - SEA - 10) * 0.6 + bs - Math.hypot(x, z) * 0.02 - nearStructure(x, z);
      if (!best || score > best.s) best = { s: score, x, z, h };
    }
    if (best) { let m = best.h; for (let dz = -8; dz <= 8; dz += 4) for (let dx = -8; dx <= 8; dx += 4) m = Math.max(m, heightAt(best.x + dx, best.z + dz)); best.cy = Math.max(m + 14, best.h + 18, SEA + 14); }
    best ||= { x: 0, z: 0, h: heightAt(0, 0), cy: Math.max(heightAt(0, 0), SEA) + 16 };
    panoC = best;
    q.length = 0;
    const cx0 = Math.floor(best.x / CS), cz0 = Math.floor(best.z / CS);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= R * R + 1) q.push([cx0 + dx, cz0 + dz]);
    q.sort((a, b) => ((a[0] - cx0) ** 2 + (a[1] - cz0) ** 2) - ((b[0] - cx0) ** 2 + (b[1] - cz0) ** 2));
    fadeIn = 0;
  }

  // cabins/ruins/pyramids spawn in ~5% of chunks (world.js placeStructures); keep them out of the foreground
  function nearStructure(x, z) {
    if (typeof hash2 !== 'function') return 0;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS); let p = 0;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (hash2(cx + dx, cz + dz, SEED + 1700) <= 0.05) p += Math.max(dx * dx + dz * dz <= 2 ? 60 : 0, 12 - 2 * Math.hypot(dx, dz));
    return p;
  }

  function streamPano() { // time-budgeted so the vista fills in quickly without stalling the menu
    const t0 = performance.now();
    while (q.length && performance.now() - t0 < 10) {
      const [cx, cz] = q[0];
      for (let nz = -1; nz <= 1; nz++) for (let nx = -1; nx <= 1; nx++) if (!chunks.has(ck(cx + nx, cz + nz))) genChunk(cx + nx, cz + nz);
      buildMesh(chunks.get(ck(cx, cz))); q.shift();
    }
  }

  const sd = new THREE.Vector3(), top = new THREE.Color(), hor = new THREE.Color(), fx = { center: new THREE.Vector3(), lightDir: new THREE.Vector3(), rayCol: new THREE.Color(1, 0.8, 0.55), lightStrength: 1, isSun: true, underwater: false };
  let loading = false;
  function titleFrame(dt, now) {
    if (loading) return;
    try {
      if (!panoWorld || world !== panoWorld) initPano();   // initPano() already forces fair weather; no need to repeat it per frame
      streamPano();
      yaw += dt * 0.035; fadeIn = Math.min(1, fadeIn + dt * 0.5);
      const t = 0.1 + 0.01 * Math.sin(now / 40000), ang = t * Math.PI * 2; // bright, warm morning light
      sd.set(Math.cos(ang), Math.sin(ang), 0.25).normalize();
      SKY.evalSRGB(1, sd.y, sd.y, top); SKY.evalSRGB(0.1, 0, sd.y, hor);
      camera.fov = 70; camera.updateProjectionMatrix();
      camera.position.set(panoC.x + 0.5, panoC.cy, panoC.z + 0.5);
      camera.rotation.set(-0.17, yaw, 0);
      if (avatar) avatar.g.visible = false;
      const u = skyMat.uniforms, mode = 'raster'; // raster: fast, crisp and identical on every GPU
      u.uTop.value.copy(top); u.uHor.value.copy(hor); u.uSunDir.value.copy(sd);
      u.uGlow.value = mode === 'raster' ? 0.3 : 0.6; u.uHDR.value = mode === 'shaders' ? 1 : 0;
      u.uClouds.value = S.clouds ? 1 : 0; u.uDrift.value = now / 600; u.uTime.value = now / 1000; u.uAng.value = ang;
      u.uCam.value.copy(camera.position); SKY.sunTransmittance(sd.y, u.uSunT.value); SKY.sunTransmittance(-sd.y, u.uMoonT.value);
      { // night-sky switch as in the game loop (main.js): the panorama's morning sun keeps the shader's night term at exactly 0,
        // so its night body never ran here - the title now compiles the smaller day program, which is also the one a new world
        // starts with (no second ~0.4 s sky compile on load). Eclipse test: the shader's night >= uEcl.z * 0.85 > 0.01, with margin.
        const nightOn = (1 - sstep(-0.25, 0.05, sd.y)) > 0.01 || u.uEcl.value.z > 0.0115 ? 1 : 0;
        if (skyMat.defines.NIGHTSKY !== nightOn) { skyMat.defines.NIGHTSKY = nightOn; skyMat.needsUpdate = true; }
      }
      skyDome.position.copy(camera.position);
      const far = R * CS, dl = 0.12 + 0.88 * sstep(-0.15, 0.25, sd.y);
      scene.fog.color.copy(hor); scene.fog.near = far * 0.7; scene.fog.far = far;
      for (const m of chunkMats) { m.uniforms.uDay.value = dl; m.uniforms.uFogColor.value.copy(hor); m.uniforms.uFogNear.value = far * 0.7; m.uniforms.uFogFar.value = far; }
      scene.background = null; renderer.autoClear = true;
      if (mode === 'shaders') {
        chunkShared.uMode.value = 1; chunkShared.uSunDir.value.copy(sd);
        chunkShared.uSunCol.value.setRGB(2.6, 1.7, 1.0);
        chunkShared.uAmbCol.value.copy(top).convertSRGBToLinear().multiplyScalar(0.7).add(new THREE.Color(0.015, 0.015, 0.03));
        chunkShared.uSkyTop.value.copy(top); chunkShared.uSkyHor.value.copy(hor); chunkShared.uTime.value = now / 1000;
        fx.center.copy(camera.position); fx.lightDir.copy(sd);
        FX.render(scene, camera, fx);
      } else {
        chunkShared.uMode.value = 0; if (typeof syncChunkDefines === 'function') syncChunkDefines(); camera.layers.enableAll();
        renderer.render(scene, camera);
      }
      $('menubg').style.setProperty('--panofade', (1 - fadeIn).toFixed(3));
    } catch (e) { console.warn('panorama', e); renderer.setClearColor(0x223344); renderer.clear(); }
  }
  function leavePano() {
    panoWorld = null;
    if (wxSaved) { try { Object.assign(WEATHER, wxSaved.W); weatherForceSnow = wxSaved.fs; } catch (e) {} wxSaved = null; }
  }

  // ---------- loading screen ----------
  let loadT = 0, loadRaf = 0;
  function load(fn) {
    const el = $('loading'); el.classList.add('show'); $('loadbar').style.width = '0%'; $('loadtxt').textContent = 'Generating terrain…';
    uiSound('open');
    leavePano(); loading = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try { fn(); } catch (e) { el.classList.remove("show"); loading = false; throw e; }
      loading = false;
      loadT = performance.now();
      cancelAnimationFrame(loadRaf);
      const step = () => {
        let meshed = 0, need = Math.min(OFFS.length, 49);
        for (let i = 0; i < need; i++) { const [dx, dz] = OFFS[i]; const c = chunks.get(ck(Math.floor(player.pos.x / CS) + dx, Math.floor(player.pos.z / CS) + dz)); if (c && c.meshed) meshed++; }
        const p = meshed / need;
        $('loadbar').style.width = Math.round(p * 100) + '%';
        $('loadtxt').textContent = p < 0.5 ? 'Generating terrain…' : p < 0.9 ? 'Building meshes…' : 'Spawning…';
        if (p >= 0.9 || performance.now() - loadT > 6000 || !playing) { el.classList.remove('show'); return; }
        loadRaf = requestAnimationFrame(step);
      };
      step();
    }));
  }

  // ---------- sound ----------
  function uiSound(kind) {
    try { initAudio(); } catch (e) {}
    if (typeof snd !== 'function') return;
    const j = 0.9 + Math.random() * 0.2;
    if (kind === 'hover') sndc('', 5200 * j, 0.018, 0.05);
    else if (kind === 'open') { sndc('click', 900 * j, 0.12, 0.18); }
    else { sndc('click', 3000 * j, 0.035, 0.35); setTimeout(() => sndc('', 1400 * j, 0.05, 0.2), 25); }
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.btn,.stab'); if (b) uiSound('click'); }, true);
  document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('.btn,.stab'); if (b && !b.contains(e.relatedTarget)) uiSound('hover'); });

  // ---------- splash texts ----------
  const SPLASHES = ['Now with flickering torches!', 'Golden hour included!', '100% more blocks!', 'Also try the Nether!', 'Voxel-licious!', 'Ray traced cows!', 'Handcrafted in JavaScript!', 'Mind the creepers!', 'Punch trees responsibly!', 'Now with weather!', 'Shaders ON!', 'Infinite-ish terrain!'];
  function splash() { const el = document.querySelector('#title .splash'); if (el) el.textContent = SPLASHES[(Math.random() * SPLASHES.length) | 0]; }

  // ---------- settings tabs (post-processes buildSettings output) ----------
  let tab = 'Graphics';
  // Graphics sections (.ssub headers) fold open/closed on click; remembered per browser
  const folded = (() => { try { return new Set(JSON.parse(localStorage.getItem('bc_folded') || '[]')); } catch (e) { return new Set(); } })();
  // sections start open, except Advanced, which starts closed
  const isClosed = name => name === 'Advanced' ? !folded.has('open:Advanced') : folded.has(name);
  function tabify() {
    const box = $('settingsbox'); if (!box) return;
    try { if (typeof UIX !== 'undefined') UIX.injectPresets(box); } catch (e) { console.warn(e); }
    const kids = [...box.children], groups = {}, order = [];
    let cur = 'General';
    const put = (name, el) => { if (!groups[name]) { groups[name] = []; order.push(name); } groups[name].push(el); };
    for (const el of kids) {
      if (el.classList.contains('shead')) { cur = el.textContent; continue; }
      const label = (el.firstChild && el.firstChild.textContent) || '';
      if (cur.startsWith('Controls')) { put(/^(Volume|Music|Stereo|Reverb|3D positional)/.test(label) ? 'Audio' : 'Controls', el); continue; }
      put(cur, el);
    }
    box.innerHTML = '';
    const bar = document.createElement('div'); bar.className = 'stabs';
    if (!groups[tab]) tab = order.includes('Graphics') ? 'Graphics' : order[0];
    for (const name of order) {
      const b = document.createElement('button'); b.className = 'stab' + (name === tab ? ' on' : ''); b.textContent = name;
      b.onclick = () => { tab = name; tabify._show(); };
      bar.appendChild(b);
    }
    const panes = {};
    for (const name of order) { const p = document.createElement('div'); p.className = 'spane'; groups[name].forEach(e => p.appendChild(e)); panes[name] = p; }
    tabify._show = () => {
      for (const b of bar.children) b.classList.toggle('on', b.textContent === tab);
      for (const n in panes) panes[n].style.display = n === tab ? 'block' : 'none';
      const p = panes[tab]; p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
    };
    box.append(bar, ...Object.values(panes));
    for (const h of box.querySelectorAll('.ssub')) {
      const name = h.textContent;
      const set = () => {
        const c = isClosed(name); h.classList.toggle('closed', c);
        for (let n = h.nextElementSibling; n && !n.classList.contains('ssub'); n = n.nextElementSibling) n.style.display = c ? 'none' : '';
      };
      h.onclick = () => { const k = name === 'Advanced' ? 'open:Advanced' : name; if (folded.has(k)) folded.delete(k); else folded.add(k); try { localStorage.setItem('bc_folded', JSON.stringify([...folded])); } catch (e) {} set(); };
      set();
    }
    tabify._show();
    for (const r of box.querySelectorAll('input[type=range]')) {
      const f = () => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
      f(); r.addEventListener('input', f);
    }
  }

  addEventListener('load', () => {
    if (typeof buildSettings === 'function') {
      const orig = buildSettings;
      buildSettings = function () { orig(); tabify(); };
    }
    splash();
  });

  return { titleFrame, leavePano, load, uiSound, splash, tabify };
})();

// ================= Round 4: photo mode, cinematic orbit, minimap, presets, perf graph, toasts =================
const UIX = (() => {
  const el = (tag, id, parent) => { const e = document.createElement(tag); if (id) e.id = id; (parent || document.body).appendChild(e); return e; };
  const isPlaying = () => typeof playing !== 'undefined' && playing && typeof world !== 'undefined' && !!world;

  // ---------- toasts ----------
  let toastBox = null;
  function toast(text, icon) {
    if (!toastBox) toastBox = el('div', 'toasts');
    const t = document.createElement('div'); t.className = 'toast';
    const i = document.createElement('span'); i.className = 'ticon'; i.textContent = icon || '★';
    const s = document.createElement('span'); s.textContent = text;
    t.append(i, s); toastBox.appendChild(t);
    while (toastBox.children.length > 4) toastBox.firstChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('in')));
    setTimeout(() => { t.classList.remove('in'); t.classList.add('out'); setTimeout(() => t.remove(), 500); }, 4200);
    try { UI.uiSound('open'); } catch (e) {}
  }
  function flags() { if (!world.uiFlags) world.uiFlags = { night: false, diamond: false, biomes: [] }; return world.uiFlags; }
  let lastWx = null, lastWorld = null, pollT = 0;
  const WX_NAMES = { clear: ['Skies are clearing', '☀'], cloudy: ['Clouds are rolling in', '☁'], rain: ['It started raining', '☂'], thunder: ['A thunderstorm approaches!', '⚡'] };
  function poll() {
    if (world !== lastWorld) { lastWorld = world; lastWx = typeof WEATHER !== 'undefined' ? WEATHER.state : null; return; }
    const f = flags();
    if (typeof time === 'number' && time > 0.52 && time < 0.97 && !f.night) { f.night = true; toast('Your first night — monsters roam the dark', '☾'); }
    if (typeof WEATHER !== 'undefined' && WEATHER.state !== lastWx) {
      lastWx = WEATHER.state;
      const cold = WEATHER.cold || WEATHER.snow > 0.3;
      const n = WEATHER.state === 'rain' && cold ? ['It started snowing', '❄'] : WX_NAMES[WEATHER.state];
      if (n) toast(n[0], n[1]);
    }
    try {
      const b = surface(Math.floor(player.pos.x), Math.floor(player.pos.z)).b;
      if (b && !f.biomes.includes(b)) { f.biomes.push(b); if (f.biomes.length > 1) toast('Biome discovered: ' + String(b).replace(/_/g, ' '), '⛰'); }
    } catch (e) {}
  }
  function wrapAddItem() {
    if (typeof addItem !== 'function' || addItem._uix) return;
    const orig = addItem;
    const w = function (id, count, dur) {
      const r = orig.apply(this, arguments);
      try { if (isPlaying() && typeof ITN !== 'undefined' && id === ITN.diamond) { const f = flags(); if (!f.diamond) { f.diamond = true; toast('DIAMONDS!', '◆'); } } } catch (e) {}
      return r;
    };
    w._uix = true; addItem = w;
  }

  // ---------- screenshot ----------
  let shotPending = false;
  function capture() {
    const c = renderer.domElement;
    const name = 'blockcraft-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.png';
    // toBlob snapshots the drawing buffer synchronously, so this must run in the same task as the render
    c.toBlob(b => {
      if (!b) { toast('Screenshot failed', '✖'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Saved ' + name, '▣');
    }, 'image/png');
    const fl = el('div'); fl.className = 'shotflash'; setTimeout(() => fl.remove(), 450);
  }

  // ---------- photo mode (free cam) & orbit cam ----------
  let camMode = 0; // 0 none, 1 photo, 2 orbit
  const pm = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), fov: 70, time: 0.3, freeze: true, saved: null, hudWas: false, anchor: null, orbitA: 0 };
  let panel = null;
  function buildPanel() {
    panel = el('div', 'photopanel');
    const tt = document.createElement('div'); tt.className = 'ptt'; tt.textContent = 'PHOTO MODE'; panel.appendChild(tt);
    const add = (label, min, max, step, get, set) => {
      const r = document.createElement('label'); r.className = 'prow';
      const s = document.createElement('span'); const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step;
      const sync = () => { i.value = get(); s.textContent = label + ': ' + (+get()).toFixed(step < 1 ? 2 : 0); };
      i.oninput = () => { set(+i.value); sync(); };
      i.onkeydown = e => e.stopPropagation();
      r.append(s, i); panel.appendChild(r); r._sync = sync; sync();
    };
    add('Time of day', 0, 1, 0.005, () => pm.time, v => { pm.time = v; });
    add('FOV', 20, 120, 1, () => pm.fov, v => { pm.fov = v; });
    add('Exposure', 0.3, 3, 0.05, () => S.exposure, v => { S.exposure = v; S.autoExposure = false; });
    add('DOF strength', 0, 3, 0.05, () => (S.dof ? (S.dofStrength ?? 1) : 0), v => { S.dof = v > 0; S.dofStrength = v; });
    add('Focus distance', 0, 128, 1, () => (S.dofFocus ?? 0), v => { S.dofFocus = v; });
    const tg = document.createElement('label'); tg.className = 'prow pcheck';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = pm.freeze; cb.onchange = () => { pm.freeze = cb.checked; };
    const sp = document.createElement('span'); sp.textContent = 'Freeze time'; tg.append(sp, cb); panel.appendChild(tg);
    const btn = document.createElement('button'); btn.className = 'pbtn'; btn.textContent = 'Take photo (F2)'; btn.onclick = () => { shotPending = true; }; panel.appendChild(btn);
    const n = document.createElement('div'); n.className = 'pnote'; n.textContent = 'WASD/Space/Shift fly (Ctrl fast) · mouse look · [ ] time · - = FOV · Esc to use sliders · F6 exit'; panel.appendChild(n);
  }
  function syncPanel() { if (panel) for (const r of panel.children) r._sync && r._sync(); }
  function enterCam(mode) {
    if (camMode === mode) { exitCam(); return; }
    if (camMode) exitCam();
    camMode = mode;
    pm.saved = { exposure: S.exposure, autoExposure: S.autoExposure, dof: S.dof, dofStrength: S.dofStrength, dofFocus: S.dofFocus };
    pm.anchor = { p: player.pos.clone(), yaw: player.yaw, pitch: player.pitch };
    pm.hudWas = document.body.classList.contains('nohud');
    document.body.classList.add('nohud', 'camfx');
    pm.pos.copy(camera.position); pm.vel.set(0, 0, 0);
    pm.fov = S.fov; pm.time = time; pm.orbitA = player.yaw;
    if (mode === 1) { if (!panel) buildPanel(); panel.style.display = 'block'; syncPanel(); toast('Photo mode — F6 to exit', '▣'); }
    else toast('Cinematic orbit — F7 to exit', '↻');
  }
  function exitCam() {
    if (!camMode) return;
    camMode = 0;
    if (pm.saved) { Object.assign(S, pm.saved); pm.saved = null; }
    if (pm.anchor) { player.yaw = pm.anchor.yaw; player.pitch = pm.anchor.pitch; pm.anchor = null; }
    if (!pm.hudWas) document.body.classList.remove('nohud');
    document.body.classList.remove('camfx');
    if (panel) panel.style.display = 'none';
  }
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), wish = new THREE.Vector3();
  // called by main tick after the normal camera is placed, before rendering
  function camHook(dt) {
    if (!camMode) return;
    if (!isPlaying() || player.dead) { exitCam(); return; }
    // pin the player in place while the camera roams (movement keys drive the camera instead)
    if (pm.anchor) { player.pos.copy(pm.anchor.p); if (player.vel) player.vel.set(0, 0, 0); }
    if (camMode === 1) {
      if (pm.freeze) time = pm.time; else pm.time = time;
      const k = keys, spd = k.ControlLeft ? 14 : 5;
      fwd.set(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
      right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      wish.set(0, 0, 0);
      if (k.KeyW) wish.add(fwd);
      if (k.KeyS) wish.sub(fwd);
      if (k.KeyD) wish.add(right);
      if (k.KeyA) wish.sub(right);
      if (k.Space) wish.y += 1;
      if (k.ShiftLeft) wish.y -= 1;
      if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(spd);
      pm.vel.lerp(wish, 1 - Math.exp(-dt * 2.5));
      pm.pos.addScaledVector(pm.vel, dt);
      if (k.BracketLeft) pm.time = (pm.time - dt * 0.03 + 1) % 1;
      if (k.BracketRight) pm.time = (pm.time + dt * 0.03) % 1;
      if (k.Minus) pm.fov = Math.max(20, pm.fov - dt * 30);
      if (k.Equal) pm.fov = Math.min(120, pm.fov + dt * 30);
      if (k.BracketLeft || k.BracketRight || k.Minus || k.Equal) syncPanel();
      camera.position.copy(pm.pos);
      camera.rotation.set(player.pitch, player.yaw, 0);
      camera.fov = pm.fov; camera.updateProjectionMatrix();
    } else {
      pm.orbitA += dt * 0.12;
      const c = pm.anchor ? pm.anchor.p : player.pos, R = 9, H = 4.5 + Math.sin(pm.orbitA * 0.7) * 1.2;
      camera.position.set(c.x + Math.sin(pm.orbitA) * R, c.y + H, c.z + Math.cos(pm.orbitA) * R);
      camera.lookAt(c.x, c.y + 1.2, c.z);
      camera.fov = 60; camera.updateProjectionMatrix();
      try { if (typeof updateAvatar === 'function') updateAvatar(0, true); } catch (e) {}
    }
  }

  // ---------- minimap ----------
  let mapOn = false, mapT = 0, mapWrap = null, mapCv = null, mapOff = null, mapN = null, mapImg = null;
  const colCache = {}, MR = 64, MSZ = MR * 2;
  function blockCol(id) {
    if (colCache[id] !== undefined) return colCache[id];
    let c = 0x777777; try { c = tileAvg(B[id].t[0]); } catch (e) {}
    return (colCache[id] = c);
  }
  function drawMap() {
    if (!mapCv) {
      mapWrap = el('div', 'minimap'); mapCv = el('canvas', null, mapWrap); mapCv.width = mapCv.height = MSZ;
      mapN = el('div', null, mapWrap); mapN.className = 'mmN'; mapN.textContent = 'N';
      el('div', null, mapWrap).className = 'mmArrow';
      mapOff = document.createElement('canvas'); mapOff.width = mapOff.height = MSZ;
    }
    const px = Math.floor(player.pos.x), pz = Math.floor(player.pos.z), py = player.pos.y;
    const oc = mapOff.getContext('2d'), img = mapImg || (mapImg = oc.createImageData(MSZ, MSZ)), d = img.data;   // reused 4x/s
    let lc = null, lk = null;
    for (let z = 0; z < MSZ; z++) for (let x = 0; x < MSZ; x++) {
      const wx = px - MR + x, wz = pz - MR + z, o = (z * MSZ + x) * 4;
      const k = ck(Math.floor(wx / CS), Math.floor(wz / CS));
      if (k !== lk) { lk = k; lc = chunks.get(k); }
      const c = lc;
      d[o + 3] = 255;
      if (!c || !c.hm) { d[o] = d[o + 1] = d[o + 2] = 22; continue; }
      const lx = wx & 15, lz = wz & 15;
      let h = c.hm[lz * CS + lx];
      if (currentDim === 1) {   // the Nether has a roof: map the first floor below the player instead of the bedrock ceiling
        h = Math.max(1, Math.min(CH - 2, Math.floor(py))); while (h > 0 && !c.d[(h * CS + lz) * CS + lx]) h--;
      }
      const id = c.d[(h * CS + lz) * CS + lx];
      const above = h + 1 < CH ? c.d[((h + 1) * CS + lz) * CS + lx] : 0;
      const col = (above && isWater(above)) || !id ? 0x3a5fd0 : blockCol(id);
      const hw = lx > 0 && !currentDim ? c.hm[lz * CS + lx - 1] : h, hn = lz > 0 && !currentDim ? c.hm[(lz - 1) * CS + lx] : h;
      const sh = Math.max(0.4, 1 + (2 * h - hw - hn) * 0.07 + (h - py) * 0.004);
      d[o] = Math.min(255, ((col >> 16) & 255) * sh); d[o + 1] = Math.min(255, ((col >> 8) & 255) * sh); d[o + 2] = Math.min(255, (col & 255) * sh);
    }
    oc.putImageData(img, 0, 0);
    if (typeof mobs !== 'undefined') for (const m of mobs) {
      if (!m || !m.pos) continue; const mx = m.pos.x - px + MR, mz = m.pos.z - pz + MR;
      if (mx < 0 || mz < 0 || mx >= MSZ || mz >= MSZ) continue;
      oc.fillStyle = m.hostile || /zombie|skeleton|creeper|spider/.test(String(m.type || m.kind || '')) ? '#ff3030' : '#ffffff';
      oc.fillRect(mx - 1.5, mz - 1.5, 3, 3);
    }
    const ctx = mapCv.getContext('2d');
    ctx.clearRect(0, 0, MSZ, MSZ); ctx.save();
    ctx.beginPath(); ctx.arc(MR, MR, MR, 0, Math.PI * 2); ctx.clip();
    ctx.translate(MR, MR); ctx.rotate(player.yaw); ctx.translate(-MR - (player.pos.x - px), -MR - (player.pos.z - pz));
    ctx.drawImage(mapOff, 0, 0); ctx.restore();
    // north marker: world north (0,-1) rotated by yaw on screen
    mapN.style.left = (50 + Math.sin(player.yaw) * 43) + '%';
    mapN.style.top = (50 - Math.cos(player.yaw) * 43) + '%';
  }

  // ---------- perf graph ----------
  let perfCv = null; const ft = new Float32Array(120); let ftI = 0, lastT = performance.now();
  function perf() {
    const now = performance.now(), dtm = now - lastT; lastT = now;
    ft[ftI = (ftI + 1) % ft.length] = dtm;
    if (!S.showFps || !isPlaying()) { if (perfCv) perfCv.style.display = 'none'; return; }
    if (!perfCv) { perfCv = el('canvas', 'perfgraph'); perfCv.width = 240; perfCv.height = 60; }
    perfCv.style.display = 'block';
    const dbg = $('debug'); if (dbg) perfCv.style.top = (dbg.offsetTop + dbg.offsetHeight + 4) + 'px';
    const c = perfCv.getContext('2d'), W = 240, H = 60;
    c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, W, H);
    const sc = v => H - Math.min(H - 2, v / 50 * H);
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(0, sc(16.7)); c.lineTo(W, sc(16.7)); c.moveTo(0, sc(33.3)); c.lineTo(W, sc(33.3)); c.stroke();
    let sum = 0, mx = 0;
    c.beginPath();
    for (let i = 0; i < ft.length; i++) {
      const v = ft[(ftI + 1 + i) % ft.length]; sum += v; mx = Math.max(mx, v);
      const x = i / (ft.length - 1) * W; if (i) c.lineTo(x, sc(v)); else c.moveTo(x, sc(v));
    }
    const avg = sum / ft.length;
    c.strokeStyle = avg < 17.5 ? '#5f5' : avg < 34 ? '#ff5' : '#f55'; c.lineWidth = 1.5; c.stroke(); c.lineWidth = 1;
    c.fillStyle = '#fff'; c.font = '11px Courier New';
    c.fillText(`${avg.toFixed(1)}ms avg ${mx.toFixed(1)}ms max ${Math.round(1000 / Math.max(1, avg))}fps`, 4, 12);
  }

  // called at the very end of main tick (same task as the render -> canvas still readable)
  function postFrame() {
    try { perf(); } catch (e) {}
    if (shotPending) { shotPending = false; try { capture(); } catch (e) { console.warn(e); } }
    if (!isPlaying()) { if (camMode) exitCam(); if (mapWrap) mapWrap.style.display = 'none'; document.body.classList.remove('mmon'); return; }
    const showMap = mapOn && !document.body.classList.contains('nohud');
    document.body.classList.toggle('mmon', showMap);
    if (mapWrap) mapWrap.style.display = showMap ? 'block' : 'none';
    const now = performance.now();
    if (mapOn && now - mapT > 250) { mapT = now; try { drawMap(); } catch (e) { console.warn('minimap', e); } }
    if (now - pollT > 1000) { pollT = now; try { poll(); } catch (e) {} }
  }

  // ---------- graphics presets ----------
  const PRESETS = {
    Potato: { renderer: 'raster', rd: 3, ao: false, fancyLeaves: false, clouds: false, ambient: false },
    Low: { renderer: 'raster', rd: 5, ao: true, fancyLeaves: true, clouds: true, ambient: true },
    Medium: { renderer: 'shaders', fxHalfRate: true, shadowStagger: 2, rd: 6, shadowRes: 1024, shadowDist: 48, ssao: false, ssr: false, ssgi: false, taa: true, bloom: true, godrays: false, volumetric: false, fog: 0.25, dof: false, motionBlur: false, fxaa: true, lensFlare: false, ao: true, clouds: true },
    High: { renderer: 'shaders', fxHalfRate: true, shadowStagger: 2, rd: 8, shadowRes: 2048, shadowDist: 72, ssao: true, ssr: true, ssgi: false, taa: true, bloom: true, godrays: true, volumetric: true, fog: 0.35, dof: false, motionBlur: false, fxaa: true, lensFlare: true, ao: true, clouds: true },
    Ultra: { renderer: 'shaders', fxHalfRate: true, shadowStagger: 2, rd: 12, shadowRes: 4096, shadowDist: 112, ssao: true, ssr: true, ssgi: true, taa: true, bloom: true, godrays: true, volumetric: true, fog: 0.4, dof: false, motionBlur: false, fxaa: true, lensFlare: true, ao: true, clouds: true },
    Cinematic: { renderer: 'shaders', fxHalfRate: true, shadowStagger: 2, rd: 12, shadowRes: 4096, shadowDist: 128, ssao: true, ssr: true, ssgi: true, taa: true, bloom: true, godrays: true, volumetric: true, fog: 0.6, dof: true, motionBlur: true, grain: true, chromatic: true, lensFlare: true, grade: 'cinematic', tonemap: 'agx', ao: true, clouds: true },
    'Ultra+': { renderer: 'shaders', rd: 12, shadowRes: 4096, shadowDist: 112, ssaa: 1.25, fxHalfRate: false, shadowStagger: 0, ssao: true, ssaoStrength: 1.0, ssr: true, ssgi: true, taa: true, bloom: true, bloomStrength: 0.6, anamorphic: true, anamorphicStrength: 0.4, godrays: true, volumetric: true, contactShadows: true, cloudShadows: true, waterFancy: true, waterPlanar: true, caustics: true, lensFlare: true, dof: false, motionBlur: false, fxaa: false, ao: true, clouds: true },
    'Cinematic+': { renderer: 'shaders', rd: 12, shadowRes: 4096, shadowDist: 128, ssaa: 1.5, fxHalfRate: false, shadowStagger: 0, ssao: true, ssaoStrength: 1.0, ssr: true, ssgi: true, taa: true, bloom: true, bloomStrength: 0.65, anamorphic: true, anamorphicStrength: 0.45, godrays: true, volumetric: true, contactShadows: true, cloudShadows: true, waterFancy: true, waterPlanar: true, caustics: true, lensFlare: true, dof: true, motionBlur: true, grain: true, chromatic: true, grade: 'cinematic', tonemap: 'agx', fog: 0.6, ao: true, clouds: true },
  };
  function applyPreset(name) {
    const p = PRESETS[name]; if (!p) return;
    const aoWas = S.ao, leavesWas = S.fancyLeaves;
    Object.assign(S, p, { shaderQuality: p.renderer === 'raster' ? 'off' : 'custom', aqBase: p.renderer === 'raster' ? 'off' : 'custom', aqSnap: null });
    try { saveSettings(); } catch (e) {}
    try { buildOffsets(); } catch (e) {}
    if (S.ao !== aoWas || S.fancyLeaves !== leavesWas) try { remeshAll(); } catch (e) {}
    try { if (typeof PT !== 'undefined' && PT.reset) PT.reset(); } catch (e) {}
    try { if (typeof PERF !== 'undefined' && PERF.reset) PERF.reset(); } catch (e) {}
    try { buildSettings(); } catch (e) {}
    toast('Graphics preset: ' + name, '⚙');
  }
  function injectPresets(box) {
    const head = [...box.children].find(e => e.classList.contains('ssub') && e.textContent === 'Quality');
    if (!head || box.querySelector('.presets')) return;
    const r = document.createElement('div'); r.className = 'presets';
    const l = document.createElement('span'); l.textContent = 'Preset:'; r.appendChild(l);
    for (const n of Object.keys(PRESETS)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'stab pre'; b.textContent = n; b.onclick = e => { e.preventDefault(); applyPreset(n); }; r.appendChild(b); }
    head.after(r);
  }

  // ---------- keys ----------
  addEventListener('keydown', e => {
    if (!isPlaying() || (typeof chatOpen !== 'undefined' && chatOpen)) return;
    if (e.code === 'F2') { e.preventDefault(); shotPending = true; return; }
    if (e.code === 'F6') { e.preventDefault(); enterCam(1); return; }
    if (e.code === 'F7') { e.preventDefault(); enterCam(2); return; }
    if (e.code === 'KeyM' && locked && !screen) { mapOn = !mapOn; if (mapOn) mapT = 0; }
  });
  addEventListener('load', wrapAddItem);

  return { toast, camHook, postFrame, injectPresets, applyPreset, exitCam, get camMode() { return camMode; } };
})();
UI.toast = UIX.toast;
