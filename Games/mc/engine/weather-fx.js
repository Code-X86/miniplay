'use strict';
// ================= WEATHER VISUALS =================
// GPU-animated rain / snow / dust, splash points, water ripples, lightning bolt geometry, the fog tint applied on top of
// the frame's fog, and the rain loop. Reads the weather state (game/weather.js WEATHER) it is given each frame.
// ---------- precipitation particles (GPU animated) ----------
const WX_R = 24, WX_HM = 64, WX_N = 4000;
const wxHMData = new Float32Array(WX_HM * WX_HM);
const wxHMTex = new THREE.DataTexture(wxHMData, WX_HM, WX_HM, THREE.RedFormat, THREE.FloatType);
wxHMTex.magFilter = wxHMTex.minFilter = THREE.NearestFilter; wxHMTex.needsUpdate = true;
const wxUni = {
  uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uHM: { value: wxHMTex }, uOrg: { value: new THREE.Vector2() },
  uWind: { value: new THREE.Vector2() }, uAmt: { value: 0 }, uBright: { value: 1 },
  uDrift: { value: new THREE.Vector2() }, uGust: { value: 0 }, uDustCol: { value: new THREE.Color(0.8, 0.55, 0.3) },
};
const WX_VERT_COMMON = `
  attribute vec4 aD; attribute float aEnd;
  uniform vec3 uCam; uniform float uT; uniform sampler2D uHM; uniform vec2 uOrg; uniform vec2 uWind; uniform float uAmt; uniform vec2 uDrift; uniform float uGust;
  varying float vA;
  const float R = ${WX_R.toFixed(1)}; const float H = 36.0;
  vec3 dropPos(float speed, float sway) {
    vec2 xz = uCam.xz + mod(aD.xy + uDrift - uCam.xz + R, 2.0 * R) - R;
    float base = uCam.y - H * 0.45;
    float y = base + mod(aD.z * H - uT * speed - base, H);
    float lift = y - uCam.y;
    xz += uWind * lift * (sway);
    vec2 cell = floor(xz) - uOrg;
    float surf = texture2D(uHM, (cell + 0.5) / ${WX_HM.toFixed(1)}).r;
    vA = (y > surf ? 1.0 : 0.0) * step(aD.w, uAmt);
    float d = length(xz - uCam.xz); vA *= 1.0 - smoothstep(R * 0.7, R, d);
    return vec3(xz.x, y, xz.y);
  }`;
function mkWxGeo(verts) {
  const g = new THREE.BufferGeometry(), n = WX_N * verts;
  const pos = new Float32Array(n * 3), aD = new Float32Array(n * 4), aEnd = new Float32Array(n);
  for (let i = 0; i < WX_N; i++) {
    const d = [Math.random() * 2 * WX_R, Math.random() * 2 * WX_R, Math.random(), i / WX_N];
    for (let v = 0; v < verts; v++) { aD.set(d, (i * verts + v) * 4); aEnd[i * verts + v] = v; }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aD', new THREE.BufferAttribute(aD, 4));
  g.setAttribute('aEnd', new THREE.BufferAttribute(aEnd, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
const rainMat = new THREE.ShaderMaterial({
  uniforms: wxUni, transparent: true, depthWrite: false, fog: false,
  vertexShader: WX_VERT_COMMON + `
    void main() {
      float speed = 22.0 + fract(aD.z * 37.0) * 6.0;
      vec3 p = dropPos(speed, 0.0);
      vec3 dir = normalize(vec3(uWind.x * 1.5, -1.0, uWind.y * 1.5));
      p -= dir * aEnd * 0.9;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `uniform float uBright; varying float vA;
    void main() { if (vA < 0.01) discard; gl_FragColor = vec4(vec3(0.62, 0.68, 0.8) * uBright, 0.38 * vA); }`,
});
const snowMat = new THREE.ShaderMaterial({
  uniforms: wxUni, transparent: true, depthWrite: false, fog: false,
  vertexShader: WX_VERT_COMMON + `
    void main() {
      float speed = 2.0 + fract(aD.z * 53.0) * 1.2;
      vec3 p = dropPos(speed, 0.4 + uGust * 2.5);
      p.x += sin(uT * 1.3 + aD.z * 40.0) * 0.4; p.z += cos(uT * 1.1 + aD.x) * 0.4;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(90.0 / -mv.z, 1.5, 8.0);
    }`,
  fragmentShader: `uniform float uBright; varying float vA;
    void main() { if (vA < 0.01) discard; vec2 c = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.2, 0.5, length(c));
      gl_FragColor = vec4(vec3(0.95) * uBright, 0.85 * vA * a); }`,
});
const rainObj = new THREE.LineSegments(mkWxGeo(2), rainMat);
const snowObj = new THREE.Points(mkWxGeo(1), snowMat);
rainObj.frustumCulled = snowObj.frustumCulled = false;
rainObj.renderOrder = snowObj.renderOrder = 5;
scene.add(rainObj, snowObj);
rainObj.layers.set(7); snowObj.layers.set(7);   // late transparents: drawn after the shader-mode water surface

// sandstorm dust: slow drifting orange grains sharing the precipitation machinery
const dustMat = new THREE.ShaderMaterial({
  uniforms: wxUni, transparent: true, depthWrite: false, fog: false,
  vertexShader: WX_VERT_COMMON + `
    void main() {
      float speed = 0.6 + fract(aD.z * 31.0) * 0.8;
      vec3 p = dropPos(speed, 1.5);
      p.y += sin(uT * 2.1 + aD.x * 3.0) * 0.6;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(60.0 / -mv.z, 1.0, 5.0);
    }`,
  fragmentShader: `uniform float uBright; uniform vec3 uDustCol; varying float vA;
    void main() { if (vA < 0.01) discard; vec2 c = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.1, 0.5, length(c));
      gl_FragColor = vec4(uDustCol * uBright, 0.6 * vA * a); }`,
});
const dustObj = new THREE.Points(mkWxGeo(1), dustMat);
dustObj.frustumCulled = false; dustObj.renderOrder = 5; dustObj.visible = false;
scene.add(dustObj); dustObj.layers.set(7);

// rain ripple rings on water surfaces (flat instanced quads)
const RIP_N = 96, ripAge = new Float32Array(RIP_N).fill(1);
const ripGeo = new THREE.InstancedBufferGeometry();
ripGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3));
ripGeo.setIndex([0, 2, 1, 0, 3, 2]);
const ripAgeAttr = new THREE.InstancedBufferAttribute(ripAge, 1).setUsage(THREE.DynamicDrawUsage);
ripGeo.setAttribute('aAge', ripAgeAttr);
const ripMat = new THREE.ShaderMaterial({
  uniforms: wxUni, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  vertexShader: `attribute float aAge; varying float vAge; varying vec2 vUv;
    void main() { vAge = aAge; vUv = position.xz * 2.0;
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uBright; varying float vAge; varying vec2 vUv;
    void main() { if (vAge >= 1.0) discard;
      float r = length(vUv), rad = 0.15 + 0.8 * vAge;
      float ring = smoothstep(0.07, 0.0, abs(r - rad)) + 0.5 * smoothstep(0.05, 0.0, abs(r - rad * 0.55));
      float a = ring * (1.0 - vAge) * 0.55 * step(r, 1.0);
      if (a < 0.01) discard;
      gl_FragColor = vec4(vec3(0.75, 0.82, 0.92) * uBright, a); }`,
});
const ripObj = new THREE.InstancedMesh(ripGeo, ripMat, RIP_N);
ripObj.frustumCulled = false; ripObj.renderOrder = 4;
{ const m = new THREE.Matrix4().makeTranslation(0, -1e4, 0); for (let i = 0; i < RIP_N; i++) ripObj.setMatrixAt(i, m); }
scene.add(ripObj); ripObj.layers.set(7);
let ripIdx = 0;
const ripM = new THREE.Matrix4();

// fog modulation (mist / sandstorm / blizzard / rain density). main.js rewrites fog every frame
// before rendering, so the multiplier is applied once per frame from scene.onBeforeRender.
let wxFogPending = false;
const wxFogTint = new THREE.Color(), wxFogTmp = new THREE.Color();
{
  const prevOBR = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    if (typeof prevOBR === 'function') prevOBR.apply(this, args);
    if (!wxFogPending) return; wxFogPending = false;
    const W = HOST.WEATHER, f = scene.fog;
    if (!f || f.near <= 1.01) return; // underwater
    const dl = typeof HOST.dayLight === 'number' ? HOST.dayLight : 1;
    const k = Math.max(0.06, 1 - 0.55 * W.mist - 0.85 * W.dust - 0.8 * W.blizzard - 0.25 * W.fogBoost);
    wxFogTint.copy(f.color);
    if (W.mist > 0.01) wxFogTint.lerp(wxFogTmp.setRGB(0.85 * dl + 0.08, 0.86 * dl + 0.08, 0.9 * dl + 0.1), 0.5 * W.mist);
    if (W.dust > 0.01) wxFogTint.lerp(wxFogTmp.setRGB(0.82 * dl, 0.58 * dl, 0.34 * dl), 0.85 * W.dust);
    if (W.blizzard > 0.01) wxFogTint.lerp(wxFogTmp.setRGB(0.88 * dl, 0.9 * dl, 0.95 * dl), 0.85 * W.blizzard);
    f.color.copy(wxFogTint); f.near *= k * k; f.far *= k;
    if (typeof chunkMats !== 'undefined') for (const m of chunkMats) {
      const u = m.uniforms; if (!u || !u.uFogColor) continue;
      u.uFogColor.value.copy(wxFogTint); u.uFogNear.value = f.near; u.uFogFar.value = f.far;
    }
  };
}

// splashes: small CPU pool of points
const SPL_N = 160, splPos = new Float32Array(SPL_N * 3), splLife = new Float32Array(SPL_N);
const splGeo = new THREE.BufferGeometry(); splGeo.setAttribute('position', new THREE.BufferAttribute(splPos, 3));
const splObj = new THREE.Points(splGeo, new THREE.PointsMaterial({ color: 0xaabbd0, size: 0.09, transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
splObj.frustumCulled = false; scene.add(splObj); splObj.layers.set(7);
let splIdx = 0;
for (let i = 0; i < SPL_N; i++) splPos[i * 3 + 1] = -1e4;

function wxSurf(x, z) {
  const chunks = HOST.chunks, ck = HOST.ck, CS = HOST.CS, CH = HOST.CH, isWater = HOST.isWater;   // host data, read once per call (hot loops below)
  const c = chunks.get(ck(x >> 4, z >> 4));
  if (!c || !c.hm) return -1e4;
  // heightmap skips water; rain should stop (and ripple) at the water surface, not the sea floor
  const lx = x & 15, lz = z & 15; let y = c.hm[lz * CS + lx];
  while (y + 1 < CH && isWater(c.d[((y + 1) * CS + lz) * CS + lx])) y++;
  return y + 1;
}
let wxHMT = 0;
function updateWxHeightmap(cam) {
  const ox = Math.floor(cam.x) - WX_HM / 2, oz = Math.floor(cam.z) - WX_HM / 2;
  for (let z = 0; z < WX_HM; z++) for (let x = 0; x < WX_HM; x++) wxHMData[z * WX_HM + x] = wxSurf(ox + x, oz + z);
  wxUni.uOrg.value.set(ox, oz); wxHMTex.needsUpdate = true;
}

// ---------- lightning ----------
const bolts = [];
const boltMat = new THREE.LineBasicMaterial({ color: 0xeef2ff, transparent: true, fog: false, depthWrite: false });
// bolt geometry for an already chosen strike (game/weather.js spawnBolt picks the spot and plays the thunder); the shape
// follows the seed, so LAN clients replaying a bolt draw the same one. Returns the ground height it strikes.
function weatherBolt(bx, bz, seed, gy0) {
  const rnd = mulberry(seed);
  let gy = gy0 !== undefined ? gy0 : wxSurf(bx, bz); if (gy < 0) gy = HOST.SEA;
  const pts = [];
  const seg = (x, y, z, x2, y2, z2) => pts.push(x, y, z, x2, y2, z2);
  let x = bx + (rnd() - 0.5) * 10, y = 150, z = bz + (rnd() - 0.5) * 10;
  const steps = 22;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, ny = 150 + (gy - 150) * t;
    const nx = i === steps ? bx + 0.5 : x + (bx + 0.5 - x) / (steps - i + 1) + (rnd() - 0.5) * 5;
    const nz = i === steps ? bz + 0.5 : z + (bz + 0.5 - z) / (steps - i + 1) + (rnd() - 0.5) * 5;
    seg(x, y, z, nx, ny, nz);
    if (rnd() < 0.25 && i < steps - 2) { // branch
      let fx = nx, fy = ny, fz = nz;
      for (let j = 0; j < 4; j++) { const qx = fx + (rnd() - 0.5) * 6, qy = fy - 3 - rnd() * 4, qz = fz + (rnd() - 0.5) * 6; seg(fx, fy, fz, qx, qy, qz); fx = qx; fy = qy; fz = qz; }
    }
    x = nx; y = ny; z = nz;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const obj = new THREE.LineSegments(g, boltMat.clone()); obj.frustumCulled = false; obj.renderOrder = 6;
  obj.layers.set(7); scene.add(obj); bolts.push({ obj, life: 0.35 });
  return gy;
}

// ---------- rain audio ----------
let rainSrc = null, rainGain = null;
function updateRainAudio() {
  if (typeof HOST.AC === 'undefined' || !HOST.AC) return;
  if (!rainSrc) {
    const len = HOST.AC.sampleRate * 2, buf = HOST.AC.createBuffer(1, len, HOST.AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    rainSrc = HOST.AC.createBufferSource(); rainSrc.buffer = buf; rainSrc.loop = true;
    const hp = HOST.AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
    const lp = HOST.AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
    rainGain = HOST.AC.createGain(); rainGain.gain.value = 0;
    rainSrc.connect(hp).connect(lp).connect(rainGain).connect(HOST.AC.destination); rainSrc.start();
  }
  const v = (HOST.playing && !HOST.paused ? 1 : 0) * HOST.S.volume * HOST.WEATHER.rain * 0.12;
  rainGain.gain.setTargetAtTime(v, HOST.AC.currentTime, 0.3);
}
// updateWeather only runs while unpaused: fade the rain loop out on the pause menu / title screen
setInterval(() => { if (rainGain && (!HOST.playing || HOST.paused)) updateRainAudio(); }, 250);

// ---------- per-frame visuals (called by game/weather.js updateWeather via ENGINE.weather.frame) ----------
function weatherFxFrame(dt, cam, W) {
  const dayLight = HOST.dayLight, isWater = HOST.isWater, getBlock = HOST.getBlock;   // host data, read once per call (hot loops below)
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.life -= dt;
    b.obj.material.opacity = b.life > 0 ? (Math.random() < 0.2 ? 0.3 : 1) : 0;
    if (b.life <= 0) { scene.remove(b.obj); b.obj.geometry.dispose(); b.obj.material.dispose(); bolts.splice(i, 1); }
  }
  if ((wxHMT -= dt) <= 0) { wxHMT = 0.25; updateWxHeightmap(cam); }
  // particles
  wxUni.uCam.value.copy(cam); wxUni.uT.value += dt;
  wxUni.uWind.value.copy(W.wind).multiplyScalar(0.5 + W.thunder + 2 * W.dust);
  wxUni.uGust.value = W.blizzard;
  const drift = (W.blizzard * 9 + W.dust * 12) * dt;
  wxUni.uDrift.value.x = (wxUni.uDrift.value.x - W.wind.x * drift) % (2 * WX_R);
  wxUni.uDrift.value.y = (wxUni.uDrift.value.y - W.wind.y * drift) % (2 * WX_R);
  dustObj.visible = W.dust > 0.01;
  dustObj.geometry.setDrawRange(0, Math.floor(WX_N * W.dust));
  wxUni.uBright.value = 0.35 + 0.65 * dayLight + W.flash;
  rainObj.visible = W.rain > 0.01; snowObj.visible = W.snow > 0.01;
  // rain uses the shared uAmt, snow shares uniforms too: use max, draw ranges limit each
  wxUni.uAmt.value = 1;
  rainObj.geometry.setDrawRange(0, Math.floor(WX_N * W.rain) * 2);
  snowObj.geometry.setDrawRange(0, Math.floor(WX_N * Math.min(1, 0.6 * W.snow + 0.4 * W.blizzard)));
  // splashes
  const nSpl = Math.floor(W.rain * 60 * dt * 10);
  for (let i = 0; i < nSpl; i++) {
    const x = cam.x + (Math.random() * 2 - 1) * 14, z = cam.z + (Math.random() * 2 - 1) * 14;
    const y = wxSurf(Math.floor(x), Math.floor(z)); if (y < 0 || Math.abs(y - cam.y) > 20) continue;
    splPos.set([x, y + 0.05, z], splIdx * 3); splLife[splIdx] = 0.25; splIdx = (splIdx + 1) % SPL_N;
    if (Math.random() < 0.5 && isWater(getBlock(Math.floor(x), Math.floor(y) - 1, Math.floor(z)))) {
      ripM.makeTranslation(x, Math.floor(y) - 0.1, z); ripObj.setMatrixAt(ripIdx, ripM); ripAge[ripIdx] = 0;
      ripIdx = (ripIdx + 1) % RIP_N; ripObj.instanceMatrix.needsUpdate = true;
    }
  }
  for (let i = 0; i < RIP_N; i++) if (ripAge[i] < 1) ripAge[i] = Math.min(1, ripAge[i] + dt / 0.9);
  ripAgeAttr.needsUpdate = true; ripObj.visible = W.rain > 0.01;
  wxFogPending = true;

  for (let i = 0; i < SPL_N; i++) {
    if (splLife[i] > 0) { splLife[i] -= dt; splPos[i * 3 + 1] += dt * 1.2; if (splLife[i] <= 0) splPos[i * 3 + 1] = -1e4; }
  }
  splGeo.attributes.position.needsUpdate = true; splObj.visible = W.rain > 0.01;
  updateRainAudio();
}
// remove every live bolt (weather reset / world change)
function weatherFxClearBolts() { for (const b of bolts) scene.remove(b.obj); bolts.length = 0; }
// no weather in the Nether / End: hide every precipitation layer, drop bolts, fade the rain loop (state already cleared)
function weatherFxOff() {
  for (const o of [rainObj, snowObj, dustObj, ripObj, splObj]) o.visible = false;
  weatherFxClearBolts();
  updateRainAudio();
}
