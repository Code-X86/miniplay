'use strict';
// ================= WEATHER =================
// Global weather state read by other systems. All scalar fields are 0..1 and move smoothly.
// This file is the game side (state machine, transitions, lightning events, puddle query); the precipitation / splash /
// ripple / lightning visuals and the rain loop live in engine/weather-fx.js (ENGINE.weather).
const WEATHER = {
  rain: 0, snow: 0, thunder: 0, flash: 0, cloudCover: 0.3,
  wet: 0, snowCover: 0, puddle: 0,   // surface wetness / accumulated snow (slow)
  state: 'clear', timer: 300, cold: false,
  wind: new THREE.Vector2(0.35, 0.12),
  // round 4: atmospheric extras (0..1, smooth) other systems may read
  mist: 0, dust: 0, blizzard: 0, fogBoost: 0, biome: 'plains', windStrength: 0.37,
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
  ENGINE.weather.clearBolts();
  mirrorWeather();
}


// ---------- lightning ----------
// bx/bz/seed given: replay a bolt another LAN client saw (same spot, same shape); returns { x, z, seed }
function spawnBolt(cam, bx, bz, seed, gy0) {
  if (bx === undefined) {
    const a = Math.random() * Math.PI * 2, dist = 20 + Math.random() * 80;
    bx = Math.floor(cam.x + Math.cos(a) * dist); bz = Math.floor(cam.z + Math.sin(a) * dist);
  }
  if (seed === undefined) seed = (Math.random() * 1e9) | 0;
  const gy = ENGINE.weather.bolt(bx, bz, seed, gy0);   // the bolt's shape follows the seed; returns the ground height it hits
  WEATHER.flash = 1;
  const d = Math.hypot(bx - cam.x, bz - cam.z), delay = d * 30;
  const gen = worldGen, live = () => playing && !paused && gen === worldGen; // no thunder after quitting / on pause
  setTimeout(() => { if (live()) { snd(200, 0.6, Math.max(0, 0.5 * (1 - d / 140))); snd(90, 2.2, 0.6); } }, delay);
  if (Math.random() < 0.3) setTimeout(() => { if (live()) { snd(60, 3.5, 0.9); snd(140, 1.2, 0.4); } }, delay + 400);
  return { x: bx, z: bz, seed, gy };
}
// wxClock advances exactly like the precipitation shader clock (engine/weather-fx.js wxUni.uT): the wind veers on it
let wxColdT = 0, wxWindA = 0.33, wxDay = 0, wxLastTime = -1, wxClock = 0;
const wxHash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
let wxMirrorBucket = -1;

// ---------- main update ----------
function updateWeather(dt, cam) {
  const W = WEATHER, enabled = S.weather !== false;
  const follow = typeof NET !== 'undefined' && NET.follower; // LAN: the world authority runs the state machine and the lightning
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
  // sandstorm: desert + stormy/windy weather; blizzard: cold + thunder-strength wind
  W.dust = app(W.dust, enabled && desert ? Math.max(T.thunder, T.precip * 0.75, W.windStrength > 0.62 ? 0.5 : 0) : 0);
  W.blizzard = app(W.blizzard, enabled && W.cold ? T.thunder : 0);
  // slowly veering, gusting wind
  const wt = wxClock;
  wxWindA += dt * 0.004 * Math.sin(wt * 0.01);
  W.windStrength = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(wt * 0.013) * Math.sin(wt * 0.031 + 2)) + 0.4 * W.thunder;
  W.wind.set(Math.cos(wxWindA) * W.windStrength, Math.sin(wxWindA) * W.windStrength);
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
  wxClock += dt;
  ENGINE.weather.frame(dt, cam, W);   // precipitation, splashes, ripples, lightning flicker, fog tint, rain loop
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
