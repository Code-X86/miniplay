'use strict';
// ================= WEATHER =================
// Global weather state read by other systems. All scalar fields are 0..1 and move smoothly.
const WEATHER = {
  rain: 0, snow: 0, thunder: 0, flash: 0, cloudCover: 0.3,
  wet: 0, snowCover: 0, puddle: 0,   // surface wetness / accumulated snow (slow)
  state: 'clear', timer: 300, cold: false,
  wind: new THREE.Vector2(0, 0),
  // round 4: atmospheric extras (0..1, smooth) other systems may read
  mist: 0, dust: 0, blizzard: 0, fogBoost: 0, biome: 'plains', windStrength: 0,
};
const WEATHER_TARGETS = {
  clear: { cloud: 0.25, precip: 0, thunder: 0, dur: [300, 900] },
  cloudy: { cloud: 0.7, precip: 0, thunder: 0, dur: [120, 300] },
  rain: { cloud: 0.9, precip: 1, thunder: 0, dur: [180, 480] },
  thunder: { cloud: 1, precip: 1, thunder: 1, dur: [120, 300] },
};
const WEATHER_NEXT = { clear: ['clear', 'cloudy', 'cloudy'], cloudy: ['clear', 'rain', 'rain', 'thunder'], rain: ['cloudy', 'clear', 'thunder'], thunder: ['rain', 'cloudy'] };
let weatherForceSnow = false;

function setWeather(state, dur) {
  if (state === 'snow') { weatherForceSnow = true; state = 'rain'; }
  else if (state !== 'rain') weatherForceSnow = false;
  if (!WEATHER_TARGETS[state]) return false;
  const d = WEATHER_TARGETS[state].dur;
  WEATHER.state = state; WEATHER.timer = dur ?? d[0] + Math.random() * (d[1] - d[0]);
  mirrorWeather();
  return true;
}
function mirrorWeather() {
  if (typeof world === 'undefined' || !world) return;
  world.weather = { state: WEATHER.state, timer: WEATHER.timer, rain: WEATHER.rain, snow: WEATHER.snow, thunder: WEATHER.thunder, cloudCover: WEATHER.cloudCover, wet: WEATHER.wet, snowCover: WEATHER.snowCover, puddle: WEATHER.puddle, forceSnow: weatherForceSnow };
}
function restoreWeather(w) {
  Object.assign(WEATHER, { rain: 0, snow: 0, thunder: 0, flash: 0, cloudCover: 0.3, wet: 0, snowCover: 0, puddle: 0, state: 'clear', timer: 300 });
  weatherForceSnow = false;
  if (w && WEATHER_TARGETS[w.state]) {
    for (const k of ['state', 'timer', 'rain', 'snow', 'thunder', 'cloudCover', 'wet', 'snowCover', 'puddle']) if (w[k] !== undefined) WEATHER[k] = w[k];
    weatherForceSnow = !!w.forceSnow;
  }
  for (const b of bolts) scene.remove(b.obj); bolts.length = 0;
  mirrorWeather();
}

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
    const W = WEATHER, f = scene.fog;
    if (!f || f.near <= 1.01) return; // underwater
    const dl = typeof dayLight === 'number' ? dayLight : 1;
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
  const c = chunks.get(ck(x >> 4, z >> 4));
  if (!c || !c.hm) return -1e4;
  // heightmap skips water; rain should stop (and ripple) at the water surface, not the sea floor
  const lx = x & 15, lz = z & 15; let y = c.hm[lz * CS + lx];
  while (y + 1 < CH && isWater(c.d[((y + 1) * CS + lz) * CS + lx])) y++;
  return y + 1;
}
let wxHMT = 0, wxColdT = 0, wxDay = 0, wxLastTime = -1;
const wxHash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function updateWxHeightmap(cam) {
  const ox = Math.floor(cam.x) - WX_HM / 2, oz = Math.floor(cam.z) - WX_HM / 2;
  for (let z = 0; z < WX_HM; z++) for (let x = 0; x < WX_HM; x++) wxHMData[z * WX_HM + x] = wxSurf(ox + x, oz + z);
  wxUni.uOrg.value.set(ox, oz); wxHMTex.needsUpdate = true;
}

// ---------- lightning ----------
const bolts = [];
const boltMat = new THREE.LineBasicMaterial({ color: 0xeef2ff, transparent: true, fog: false, depthWrite: false });
// bx/bz/seed given: replay a bolt at a fixed spot with a fixed shape
function spawnBolt(cam, bx, bz, seed, gy0) {
  if (bx === undefined) {
    const a = Math.random() * Math.PI * 2, dist = 20 + Math.random() * 80;
    bx = Math.floor(cam.x + Math.cos(a) * dist); bz = Math.floor(cam.z + Math.sin(a) * dist);
  }
  if (seed === undefined) seed = (Math.random() * 1e9) | 0;
  const rnd = mulberry(seed);
  let gy = gy0 !== undefined ? gy0 : wxSurf(bx, bz); if (gy < 0) gy = SEA;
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
  WEATHER.flash = 1;
  const d = Math.hypot(bx - cam.x, bz - cam.z), delay = d * 30;
  const gen = worldGen, live = () => playing && !paused && gen === worldGen; // no thunder after quitting / on pause
  // place the thunder 12 blocks away in the bolt's direction: the HRTF panner gives it a side and depth, while the
  // explicit volume keeps distant rumbles audible past the panner's 64-block cutoff
  const dl = d || 1, tx = cam.x + (bx - cam.x) / dl * 3, tz = cam.z + (bz - cam.z) / dl * 3;
  setTimeout(() => { if (live()) {
    const v1 = Math.max(0, 0.55 * (1 - d / 140));
    if (typeof BCAUDIO !== 'undefined' && BCAUDIO.playSample && typeof SOUND_ASSETS !== 'undefined' && SOUND_ASSETS && SOUND_ASSETS.thunder_roll && BCAUDIO.playSample('thunder_roll', Math.min(1, v1 * 1.6), tx, cam.y + 2, tz, 0.92 + Math.random() * 0.12)) return;
    sndc('thunder', 200, 0.6, v1, tx, cam.y + 2, tz); sndc('', 90, 2.2, 0.6, tx, cam.y + 2, tz);
  } }, delay);
  if (Math.random() < 0.3) setTimeout(() => { if (live() && !(typeof BCAUDIO !== 'undefined' && BCAUDIO.sampleReady && BCAUDIO.sampleReady('thunder_roll'))) { sndc('thunder', 60, 3.5, 0.9, tx, cam.y + 2, tz); sndc('', 140, 1.2, 0.4, -tx + 2 * cam.x, cam.y + 2, -tz + 2 * cam.z); } }, delay + 400);
  return { x: bx, z: bz, seed, gy };
}

// ---------- rain audio ----------
let rainSrc = null, rainGain = null;
function updateRainAudio() {
  if (typeof AC === 'undefined' || !AC) return;
  if (!rainSrc) {
    const len = AC.sampleRate * 2, buf = AC.createBuffer(2, len, AC.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    rainSrc = AC.createBufferSource(); rainSrc.buffer = buf; rainSrc.loop = true;
    const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
    rainGain = AC.createGain(); rainGain.gain.value = 0;
    const out = (typeof BCAUDIO !== 'undefined' && BCAUDIO.ambience) ? BCAUDIO.ambience() : null;
    rainSrc.connect(hp).connect(lp).connect(rainGain).connect(out || AC.destination); rainSrc.start();
  }
  const v = (playing && !paused ? 1 : 0) * S.volume * WEATHER.rain * 0.12;
  rainGain.gain.setTargetAtTime(v, AC.currentTime, 0.3);
}
// updateWeather only runs while unpaused: fade the rain loop out on the pause menu / title screen
setInterval(() => { if (rainGain && (!playing || paused)) updateRainAudio(); }, 250);
let wxMirrorBucket = -1;

// ---------- main update ----------
function updateWeather(dt, cam) {
  const W = WEATHER, enabled = S.weather !== false;
  const follow = false; // weather is always simulated locally
  if (gameRule('doWeatherCycle')) W.timer -= dt;
  if (W.timer <= 0 && follow) W.timer = 0;
  else if (W.timer <= 0) { const n = WEATHER_NEXT[W.state]; setWeather(n[Math.floor(Math.random() * n.length)]); }
  // biome check
  if ((wxColdT -= dt) <= 0) {
    wxColdT = 1;
    const b = surface(Math.floor(cam.x), Math.floor(cam.z)).b;
    W.biome = b;
    W.cold = weatherForceSnow || b === 'snow' || b === 'frozen_ocean' || cam.y > 95;
  }
  const T = enabled ? WEATHER_TARGETS[W.state] : WEATHER_TARGETS.clear;
  const r = dt / 20; // full 0..1 transition takes ~20s
  const app = (cur, tgt) => cur + Math.max(-r, Math.min(r, tgt - cur));
  W.cloudCover = app(W.cloudCover, T.cloud);
  const desert = W.biome === 'desert' && !W.cold;
  W.rain = app(W.rain, W.cold || desert ? 0 : T.precip);
  // sandstorm: desert + stormy weather; blizzard: cold + thunder-strength snow. Both are wind effects, so no wind = no dust.
  W.dust = app(W.dust, 0);
  W.blizzard = app(W.blizzard, enabled && W.cold ? T.thunder : 0);
  W.windStrength = 0; W.wind.set(0, 0);
  // morning mist: dawn, low ground / near water, not every day; lingering haze after rain
  if (typeof time === 'number') { if (wxLastTime >= 0 && time < wxLastTime - 0.5) wxDay++; wxLastTime = time; }
  const td = (((typeof time === 'number' ? time : 0.25) + 0.5) % 1) - 0.5; // 0 = sunrise
  const dawn = Math.exp(-((td - 0.025) * (td - 0.025)) / 0.0025);
  const low = cam.y < SEA + 14 ? 1 : Math.max(0, 1 - (cam.y - SEA - 14) / 20);
  const mistDay = 0.35 + 0.65 * wxHash(wxDay);
  W.mist = app(W.mist, enabled ? Math.min(1, dawn * low * mistDay * (1 - 0.6 * W.dust) + 0.35 * W.wet * (1 - W.rain)) : 0);
  W.fogBoost = W.rain * 0.6 + W.snow * 0.5;
  W.snow = app(W.snow, W.cold ? T.precip : 0);
  W.thunder = app(W.thunder, T.thunder);
  // surface state
  W.wet = W.rain > 0.2 ? Math.min(1, W.wet + dt / 30 * W.rain) : Math.max(0, W.wet - dt / 120);
  // puddles: fill slowly with rain (heavier rain fills faster), drain/evaporate slowly after; freeze away in snow
  if (W.snow > 0.2 || W.cold) W.puddle = Math.max(0, W.puddle - dt / 20);
  else if (W.rain > 0.15) W.puddle = Math.min(1, W.puddle + dt / 75 * W.rain * (0.5 + W.rain));
  else W.puddle = Math.max(0, W.puddle - dt / 240);
  W.snowCover = W.snow > 0.2 ? Math.min(1, W.snowCover + dt / 180 * W.snow) : Math.max(0, W.snowCover - dt / 300);
  W.flash = Math.max(0, W.flash - dt * 3.5);
  if (!follow && W.thunder > 0.5 && Math.random() < dt / 9) spawnBolt(cam);
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.life -= dt;
    b.obj.material.opacity = b.life > 0 ? (Math.random() < 0.2 ? 0.3 : 1) : 0;
    if (b.life <= 0) { scene.remove(b.obj); b.obj.geometry.dispose(); b.obj.material.dispose(); bolts.splice(i, 1); }
  }
  if ((wxHMT -= dt) <= 0) { wxHMT = 0.25; updateWxHeightmap(cam); }
  // particles
  wxUni.uCam.value.copy(cam); wxUni.uT.value += dt;
  wxUni.uWind.value.set(0, 0);
  wxUni.uGust.value = 0;
  wxUni.uDrift.value.x = 0; wxUni.uDrift.value.y = 0;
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
  { const mb = Math.floor(W.timer / 5); if (mb !== wxMirrorBucket) { wxMirrorBucket = mb; mirrorWeather(); } }
}

// CPU mirror of the terrain shader's puddleDepth() (ao = 1) so gameplay fx match what is drawn.
// Returns 0..1 puddle coverage of the top face at block (x, y, z) (y = the solid block), 0 when covered/off.
function puddleAt(wx, y, wz) {
  const lvl = typeof S !== 'undefined' && S.puddles ? Math.min(1, (WEATHER.puddle || 0) * (S.puddleAmt || 1)) : 0;
  if (lvl < 0.005 || WEATHER.snowCover > 0.5) return 0;
  const bx = Math.floor(wx), bz = Math.floor(wz);
  if (typeof skyAt === 'function' && !skyAt(bx, y + 1, bz)) return 0;
  const id = getBlock(bx, y, bz); const b = typeof B !== 'undefined' ? B[id] : null;
  if (!id || !b || b.liquid || b.transp || b.leaves || b.plant) return 0;
  const fr = x => x - Math.floor(x), h = (x, z) => fr(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453);
  const vn = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
    const a = h(ix, iz), b2 = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1); return (a + (b2 - a) * fx) + ((c + (d - c) * fx) - (a + (b2 - a) * fx)) * fz; };
  const pn = vn(wx * 0.09, wz * 0.09) * 0.5 + vn(wx * 0.31 + 3.7, wz * 0.31 + 3.7) * 0.32 + vn(wx * 1.1 + 9.1, wz * 1.1 + 9.1) * 0.18;
  const pd = (pn - (0.80 + (0.30 - 0.80) * lvl)) / 0.14;
  const t = Math.max(0, Math.min(1, pd / 0.35)); return t * t * (3 - 2 * t);
}
