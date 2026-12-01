'use strict';
// ================= FRAME RENDERING =================
// ENGINE.renderFrame / ENGINE.renderPanorama / ENGINE.perfText. The game poses the camera (ENGINE.camera) and hands over
// everything else that decides the look of a frame in one plain object; nothing here reads the game's frame state directly.
const waterFog = new THREE.Color(0x1a3a9a);
const skyTopC = new THREE.Color(), skyHorC = new THREE.Color(), fxEnv = { center: new THREE.Vector3(), lightDir: new THREE.Vector3(), rayCol: new THREE.Color(), lightStrength: 1, isSun: true, underwater: false };
const _sd = new THREE.Vector3(), _lightDir = new THREE.Vector3(), _grey = new THREE.Color(), _fogW = new THREE.Color();
const tmpC = new THREE.Color();
let fogLim = 0, cloudDrift = 0;   // streaming-aware fog limit (eases out as the ring meshes in), cloud drift clock

// F = { dt, now,            frame delta (s, clamped) and timestamp (ms)
//       time,               day cycle 0..1 (0.25 = noon side of sunrise ... as world.time)
//       dayLight,           0.12..1 sky light factor the game derived from time / dimension
//       dim, dimEnv,        0 overworld | 1 nether | 2 end, and that dimension's environment (game/dimension.js DIM_ENV) or null
//       weather,            weather state (game/weather.js WEATHER: rain, snow, cloudCover, flash, wet, puddle, snowCover)
//       underwater, eyeWC,  camera eye inside water, and the smoothed water colour / murk around it ([r, g, b, murk, k])
//       focus,              world position the post effects centre on (player feet: shadow cascade, height fog)
//       overlay }           draw the overlay view (first-person hand, ENGINE.setOverlay) on top
function renderFrame(F) {
  const S = HOST.S, CS = HOST.CS, OFFS = HOST.OFFS, chunks = HOST.chunks, ck = HOST.ck;   // host data, read once per call (hot loops below)
  const dt = F.dt, now = F.now, dayLight = F.dayLight, DE = F.dimEnv, underwater = F.underwater, eyeWC = F.eyeWC, W = F.weather, p = F.focus;
  const ang = F.time * Math.PI * 2, sunY = Math.sin(ang);
  const sd = _sd.set(Math.cos(ang), Math.sin(ang), 0.25).normalize();
  SKY.evalSRGB(1, sd.y, sd.y, skyTopC);
  SKY.evalSRGB(0.04, 0, sd.y, skyHorC); // horizon, azimuth perpendicular to the sun
  const wxPrecip = Math.max(W.rain, W.snow), wxOver = W.cloudCover * (0.4 + 0.6 * wxPrecip), wxDim = 1 - 0.7 * wxOver * Math.max(wxPrecip, W.cloudCover > 0.6 ? 0.5 : 0);
  if (wxOver > 0.01) { // overcast: desaturate & darken sky/fog toward grey
    const g = (0.3 + 0.35 * dayLight) * (1 - 0.35 * wxPrecip);
    skyTopC.lerp(_grey.setRGB(g, g, g * 1.05), 0.75 * wxOver); skyHorC.lerp(_grey.setRGB(g * 1.1, g * 1.1, g * 1.15), 0.7 * wxOver);
  }
  if (W.flash > 0) { skyTopC.offsetHSL(0, 0, 0.3 * W.flash); skyHorC.offsetHSL(0, 0, 0.25 * W.flash); }
  if (DE) { skyTopC.copy(DE.skyTop); skyHorC.copy(DE.skyHor); }
  chunkShared.uDimAmb.value.copy(DE ? DE.amb : _grey.setRGB(0, 0, 0)); chunkShared.uMinLight.value = DE ? DE.minLight : 0.045;
  skyDome.visible = !DE; dimSkyFrame(camera.position, now, F.dim, DE);
  if ('uWet' in chunkShared) chunkShared.uWet.value = W.wet;
  if ('uPuddle' in chunkShared) chunkShared.uPuddle.value = S.puddles ? Math.min(1, (W.puddle || 0) * S.puddleAmt) : 0;
  if ('uRain' in chunkShared) chunkShared.uRain.value = W.rain;
  if ('uSnow' in chunkShared) chunkShared.uSnow.value = W.snowCover;
  if ('uFlash' in chunkShared) chunkShared.uFlash.value = W.flash;
  if (typeof syncChunkDefines === 'function') syncChunkDefines();   // picks the WET shader variant when rain/snow starts or stops
  tmpC.copy(skyHorC);
  skyMat.uniforms.uTop.value.copy(skyTopC); skyMat.uniforms.uHor.value.copy(skyHorC);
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
  cloudDrift += dt * 1.5;
  clouds.visible = S.clouds;
  skyMat.uniforms.uClouds.value = S.clouds ? 1 : 0;
  skyMat.uniforms.uDrift.value = cloudDrift;
  skyMat.uniforms.uTime.value = now / 1000;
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
  chunkShared.uTime.value = now / 1000;
  chunkShared.uWind.value = S.waving ?? 1; chunkShared.uShadowSoft.value = 100 * (S.shadowSoft ?? 1);
  chunkShared.uCaustics.value = (S.caustics ?? true) ? 1 : 0;
  if (typeof waterSimUpdate === 'function') waterSimUpdate(now);
  chunkShared.uWaterWave.value = S.waterWaves ?? 1; chunkShared.uGlow.value = S.glow ?? 1;
  if (mode === 'shaders') {
    chunkShared.uMode.value = 1; syncChunkDefines();
    scene.background = null;
    renderer.autoClear = true;
    fxEnv.center.copy(p); fxEnv.lightDir.copy(lightDir); fxEnv.lightStrength = isSun ? sunStr : 0.3;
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
  if (F.overlay && overlayScene) { renderer.clearDepth(); renderer.render(overlayScene, overlayCam); }
  renderer.autoClear = true;
}

// title-screen panorama: fixed warm morning light, raster renderer (fast, crisp and identical on every GPU). The caller
// places the camera; ang = sun angle (time * 2 pi), far = fog distance of the streamed vista.
const _pSd = new THREE.Vector3(), _pTop = new THREE.Color(), _pHor = new THREE.Color(), _pFx = { center: new THREE.Vector3(), lightDir: new THREE.Vector3(), rayCol: new THREE.Color(1, 0.8, 0.55), lightStrength: 1, isSun: true, underwater: false };
function renderPanorama(now, ang, far) {
  const sd = _pSd, top = _pTop, hor = _pHor, fx = _pFx;
  sd.set(Math.cos(ang), Math.sin(ang), 0.25).normalize();
  SKY.evalSRGB(1, sd.y, sd.y, top); SKY.evalSRGB(0.1, 0, sd.y, hor);
  if (avatar) avatar.g.visible = false;
  const u = skyMat.uniforms, mode = 'raster'; // raster: fast, crisp and identical on every GPU
  u.uTop.value.copy(top); u.uHor.value.copy(hor); u.uSunDir.value.copy(sd);
  u.uGlow.value = mode === 'raster' ? 0.3 : 0.6; u.uHDR.value = mode === 'shaders' ? 1 : 0;
  u.uClouds.value = HOST.S.clouds ? 1 : 0; u.uDrift.value = now / 600; u.uTime.value = now / 1000; u.uAng.value = ang;
  u.uCam.value.copy(camera.position); SKY.sunTransmittance(sd.y, u.uSunT.value); SKY.sunTransmittance(-sd.y, u.uMoonT.value);
  { // night-sky switch as in renderFrame: the panorama's morning sun keeps the shader's night term at exactly 0,
    // so its night body never ran here - the title now compiles the smaller day program, which is also the one a new world
    // starts with (no second ~0.4 s sky compile on load). Eclipse test: the shader's night >= uEcl.z * 0.85 > 0.01, with margin.
    const nightOn = (1 - sstep(-0.25, 0.05, sd.y)) > 0.01 || u.uEcl.value.z > 0.0115 ? 1 : 0;
    if (skyMat.defines.NIGHTSKY !== nightOn) { skyMat.defines.NIGHTSKY = nightOn; skyMat.needsUpdate = true; }
  }
  skyDome.position.copy(camera.position);
  const dl = 0.12 + 0.88 * sstep(-0.15, 0.25, sd.y);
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
}

// performance overlay: what was drawn this frame, what culling skipped, which expensive passes were reused from cache
function perfText(mode, fps) {
  const i = renderer.info.render, R = RSTATS, m = R.mobAnim + R.mobSkip;
  return `${fps} fps  ${(1000 / Math.max(fps, 1)).toFixed(1)} ms  [${mode}]  render scale ${Math.round(PERF.scale * 100)}%${HOST.S.autoQuality ? '  auto quality: ' + HOST.S.shaderQuality : ''}\n` +
    `Meshing: ${HOST.S.meshWorker ? (MESHW.ok ? 'worker (' + MESHW.busy + ' in flight)' : 'main thread (worker failed)') : 'main thread'}${HOST.S.chunkLod ? '  LOD > ' + HOST.S.lodDist + ' chunks' : ''}${HOST.S.greedyMesh ? '  greedy' : ''}${HOST.S.instItems ? '  instanced items' : ''}\n` +
    `Draw calls: ${i.calls}   Triangles: ${(i.triangles / 1000).toFixed(1)}k   GPU geometries: ${renderer.info.memory.geometries}\n` +
    `Chunk meshes: ${R.meshes} (${R.hidden} fully hidden)   Sections drawn ${R.secDrawn}/${R.secTotal}  occluded ${R.secOcc}  off-frustum ${R.secFrustum}${HOST.S.occlusionCulling ? '' : '  [occlusion off]'}\n` +
    `Shadow map: ${R.shadow}  (rendered ${R.shadowR} / cached ${R.shadowC})\n` +
    `Mirrors: ${R.mirState}  planes ${R.mirPlanes}  views rendered ${R.mirR} / cached frames ${R.mirC}   Sea reflection: ${R.planar}\n` +
    `Mobs animated ${R.mobAnim}/${m} (off-screen skipped ${R.mobSkip})`;
}
