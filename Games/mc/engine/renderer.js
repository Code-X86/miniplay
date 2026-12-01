'use strict';
// ================= RENDERER, CAMERA, SKY DOME =================
// Created once by ENGINE.init() (game/main.js, right after the settings are loaded), in the same order as before the split
// so object / material ids - and with them three's draw-order tie-breaks - are unchanged.
let renderer = null, camera = null, clouds = null, skyMat = null, skyDome = null;
let overlayScene = null, overlayCam = null;   // overlay view drawn over the world (first-person hand): ENGINE.setOverlay
function initRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = false;   // skip the synchronous driver info-log reads after every program link
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));   // 1.5x is still supersampled on HiDPI; 2x was 78% more pixels
  renderer.setSize(innerWidth, innerHeight);
  renderer.domElement.id = 'game';
  document.body.prepend(renderer.domElement);
  renderer.info.autoReset = false;   // per-frame totals (reset at the top of tick) for the performance overlay
  camera = new THREE.PerspectiveCamera(HOST.S.fov, innerWidth / innerHeight, 0.05, 1000);
  camera.rotation.order = 'YXZ';
  scene.fog = new THREE.Fog(0x88bbff, 50, 100);
  scene.background = new THREE.Color(0x88bbff);
  FX.init(renderer);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    if (overlayCam) { overlayCam.aspect = camera.aspect; overlayCam.updateProjectionMatrix(); }
    renderer.setSize(innerWidth, innerHeight);
  });
  if (overlayCam) { overlayCam.aspect = camera.aspect; overlayCam.updateProjectionMatrix(); }

  // sky dome shader (engine/sky.js): atmosphere, sun/moon disks, stars and volumetric clouds all in one pass
  clouds = new THREE.Object3D(); // visibility flag for the shader cloud layer
  skyMat = SKY.createMaterial();
  // Draw the sky LAST among opaque objects and depth-test it: terrain/caves already wrote depth, so the expensive atmosphere +
  // cloud fragment shader only runs on pixels that can actually show sky (a big saving in caves, houses and dense terrain).
  skyMat.depthTest = true;
  skyDome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 16), skyMat);
  skyDome.renderOrder = 900; skyDome.frustumCulled = false;
  for (const o of [skyDome, clouds]) { o.layers.set(3); scene.add(o); }
  addEventListener('resize', () => PERF.apply());   // engine/perf.js dynamic resolution keeps its scale across resizes
  SHWARM = createWarmup();                          // engine/warmup.js
}
function squareTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 32; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; }
