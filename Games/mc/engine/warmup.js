'use strict';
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
// Created by ENGINE.init (it needs the renderer); ENGINE.warmTick drives it from the game loop.
let SHWARM = null;
function createWarmup() {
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
      if (typeof ITEM_INST !== 'undefined' && HOST.S.instItems) o(ITEM_INST.material(), 'inst');
    } catch (e) { console.warn('shader warm-up protos', e); }
    return (protos = L);
  }
  function warm() {
    const dummy = new THREE.Scene(), dummyH = new THREE.Scene(), dummyN = new THREE.Scene(), geo = new THREE.BufferGeometry(), clones = [], keep = new Set(), prev = kept;
    try {
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3), 3));   // RGB vertex colours, as every mesh here has (vertexAlphas is in the key)
      dummy.fog = scene.fog;   // whether the drawing scene has fog is part of every program's key: world-scene materials here,
                               // full-screen passes and the half-res cloud pass (drawn in their own fogless scenes) in dummyN
      dummyH.fog = overlayScene.fog;   // first-person hand (ENGINE.setOverlay): drawn in its own (fogless) scene, so its keys differ
      // the stand-in has the same object kind as the real one (instancing is part of a program's key)
      // ShaderMaterial.clone() deep-copies texture uniforms (r128 cloneUniforms): point them back at the originals, so a kept
      // clone holds no Texture copy of its own (no stale atlas / canvas after a resource-pack change, nothing extra to upload)
      const add = (m, kind, g, sc = dummy) => { const c = m.clone(); clones.push(c);
        if (m.uniforms && c.uniforms !== m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture && c.uniforms[k]) c.uniforms[k].value = v; }
        sc.add(kind === 'inst' ? new THREE.InstancedMesh(g || geo, c, 1) : kind === 'line' ? new THREE.LineSegments(g || geo, c) : kind === 'points' ? new THREE.Points(g || geo, c) : kind === 'sprite' ? new THREE.Sprite(c) : new THREE.Mesh(g || geo, c)); return c; };
      const sp = HOST.S.renderer === 'shaders' ? 1 : 0, D = chunkDefineSet(sp);   // the chunk variants this renderer selects (syncChunkDefines)
      for (const wet of [D.WET, 1 - D.WET])   // the current weather's variant first, then the one rain / snow or clearing selects
        for (const m of [matWater, matOpaque, matOpaqueFar, matOpaqueG, matOpaqueGFar]) {   // biggest first
          if (m.vertexShader === GREEDY_VS && !HOST.S.greedyMesh) continue;
          const c = add(m); c.defines.SP = D.SP; c.defines.MIRRORS = D.MIRRORS; c.defines.WET = wet; c.defines.REFR = D.REFR;
        }
      if (sp) {   // shader renderer only: depth pre-pass variants (fx.js scenePass), full-screen passes, half-res cloud pass
        for (const m of [matOpaque, matOpaqueG]) if (m === matOpaque || HOST.S.greedyMesh) add(m).defines = { SP: 1, MIRRORS: 0, WET: 0, REFR: 0, FAR: 0, PREPASS: 1 };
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
        seen.clear(); overlayScene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && !seen.has(m)) { seen.add(m); add(m, 'mesh', o.geometry, dummyH); } });
      }
      const linked = new Set();
      gl.linkProgram = p => { linked.add(p); P.linkProgram.call(gl, p); };
      gl.getProgramParameter = (p, k) => linked.has(p) ? 0 : P.getProgramParameter.call(gl, p, k);   // no blocking wait during compile
      gl.deleteProgram = p => { pend.push(p); };   // superseded keepers may still be linking: delete once done (driver cache kept)
      renderer.compile(dummy, camera); renderer.compile(dummyN, camera); renderer.compile(dummyH, overlayCam);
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
    const sp = HOST.S.renderer === 'shaders' ? 1 : 0, D = chunkDefineSet(sp), sig = sp + '' + D.MIRRORS + D.WET + D.REFR + !!HOST.S.greedyMesh + (sp ? FX.combDefines() : '');
    if (sig === warmed) return;
    warmed = sig;
    try { warm(); } catch (e) { console.warn('shader warm-up', e); }
  }
  return { tick };
}
