'use strict';
// ================= ENGINE: the graphics engine's public interface =================
// The game talks to the renderer through ENGINE (this object) and the engine reads game data only through HOST (filled by
// ENGINE.bind, see game/host.js). Both are plain globals so the classic-script layout keeps working without a bundler.
// Engine internals (scene, materials, FX, SKY, CULL, MIRROR, MESHW, ...) stay globals too; ARCHITECTURE.md lists the ones
// the game still uses directly.
//
// Load order: this file is the first engine script (right after three.js and common/noise.js); the members below call into
// engine files loaded later, so nothing here may run before game/main.js calls ENGINE.init().

// Game data the engine reads (block tables, world queries, settings, player / entity state): the object handed to
// ENGINE.bind. Its members are documented in game/host.js, the only place that builds it. A plain object literal (values +
// getters) keeps V8's fast property access; engine hot loops copy what they need into locals once per call.
let HOST = null;

const ENGINE = {
  // ---- setup ----
  // bind(host): install the game's host interface. Must run before engine/meshcore.js loads (its lookup tables are built
  // from HOST.B at load time); game/host.js does it right after the block tables, world and settings exist.
  bind(host) { HOST = host; return ENGINE; },
  get host() { return HOST; },
  // init(): create the WebGL renderer and its canvas (prepended to <body>, id "game"), the camera, scene fog, the post
  // pipeline, the sky dome and the shader warm-up. Call once, after the settings are loaded (reads HOST.S.fov).
  init() { initRenderer(); return ENGINE; },
  get renderer() { return renderer; },
  get canvas() { return renderer ? renderer.domElement : null; },
  get camera() { return camera; },       // the game poses it every frame (position, rotation, fov) before renderFrame
  get scene() { return scene; },
  // setOverlay(scene, camera): a second view drawn over the world after a depth clear (the first-person hand). Its
  // materials are included in the shader warm-up; its camera's aspect follows the canvas.
  setOverlay(sc, cam) { overlayScene = sc; overlayCam = cam; },
  // applySettings(): re-read settings the engine caches outside the per-frame path (today: the camera FOV). Everything
  // else (shader preset, renderer, effects, shadow / mirror / water options) is read from HOST.S every frame.
  applySettings() { camera.fov = HOST.S.fov; camera.updateProjectionMatrix(); },

  // ---- per frame ----
  // frameStart(rawMs): feed the frame time to dynamic resolution and auto quality, reset the per-frame draw counters.
  frameStart(rawMs) { PERF.tick(rawMs); AQ.tick(rawMs); renderer.info.reset(); },
  // warmTick(onTitle, now): background shader warm-up; only does work on the title screen once it has settled.
  warmTick(onTitle, now) { SHWARM.tick(onTitle, now); },
  // renderFrame(F): sky, light, fog and shader uniforms from F, culling, then the shader pipeline (FX) or the raster pass,
  // then the overlay. F is documented at engine/frame.js renderFrame.
  renderFrame(F) { renderFrame(F); },
  // renderPanorama(now, ang, far): title-screen vista with fixed morning light (camera placed by the caller).
  renderPanorama(now, ang, far) { renderPanorama(now, ang, far); },
  // clear(color): fill the canvas with one colour (error fallback).
  clear(color) { renderer.setClearColor(color); renderer.clear(); },
  // resetFog(): forget the streaming-aware fog limit (teleport / dimension change: fog snaps to the freshly loaded ring).
  resetFog() { fogLim = 0; },
  // animateTextures(t): advance animated atlas tiles (water, lava, fire, portals) to time t (s) and upload the atlas.
  animateTextures(t) { animateTextures(t); atlasTex.needsUpdate = true; },

  // ---- chunk meshes (c = a chunk record from game/world.js; lod = simplified far mesh) ----
  meshChunk(c, lod) { buildMesh(c, lod); },               // synchronous build
  meshChunkSoon(c, lod) { return buildMeshSoon(c, lod); },// block edit: worker when available, the old mesh stays until it lands
  submitChunk(c, lod) { return MESHW.submit(c, lod); },   // streaming: queue for the mesh worker; false = queue full / no worker
  get workerOk() { return MESHW.ok; },                     // the mesh worker has not failed (false: everything meshes on the page)
  disposeChunk(c) { disposeMeshes(c); },                   // free a chunk's GPU meshes
  lightsChanged() { lightsRev++; },                        // chunk set or light sources changed: drop cached nearby-light lists

  // ---- objects in the world scene (models, effects, item meshes) ----
  add(o) { scene.add(o); },
  remove(o) { scene.remove(o); },

  // ---- weather visuals (state lives in game/weather.js) ----
  weather: {
    frame(dt, cam, W) { weatherFxFrame(dt, cam, W); },            // precipitation, splashes, ripples, bolt flicker, fog tint, rain loop
    bolt(x, z, seed, gy) { return weatherBolt(x, z, seed, gy); }, // draw a lightning bolt; returns the ground height it strikes
    clearBolts() { weatherFxClearBolts(); },
    off() { weatherFxOff(); },                                    // hide every weather layer (Nether / End)
  },

  // ---- output / diagnostics ----
  // screenshot(cb, type): canvas snapshot as a Blob (call in the same task as the render: the drawing buffer is not kept)
  screenshot(cb, type) { renderer.domElement.toBlob(cb, type || 'image/png'); },
  // stats(): numbers for overlays and tests
  stats() {
    return { renderScale: PERF.scale, frameMs: PERF.ms, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      programs: renderer.info.programs.length, geometries: renderer.info.memory.geometries, culling: RSTATS, prepass: RSTATS.prepass,
      meshWorker: { enabled: !!HOST.S.meshWorker, ok: MESHW.ok, inFlight: MESHW.busy } };
  },
  perfText(mode, fps) { return perfText(mode, fps); },   // the performance overlay's text
  // dynamic resolution / auto quality hooks for the settings menu
  perf: { reset() { PERF.reset(); }, autoQualityToggled() { AQ.toggled(); } },
};
