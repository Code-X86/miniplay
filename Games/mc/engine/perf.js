'use strict';
// ================= DYNAMIC RESOLUTION + AUTO QUALITY =================
// Dynamic resolution: the WebGL canvas renders at basePixelRatio * scale (HUD is HTML, so it stays sharp). It reacts fast
// when a frame is badly over budget, then creeps back up with a growing back-off so a V-Sync-capped game doesn't bounce.
// The title screen and pause menu do not drive adaptation: their frame rate is intentionally limited.
const PERF = (() => {
  let scale = 1, aqScale = 1, ema = 1000 / 60, t = 0, good = 0, wait = 2, applied = 1;
  const base = () => Math.min(devicePixelRatio, 1.5);
  function apply() {
    const want = Math.round(scale * aqScale * 100) / 100;
    if (want === applied) return;
    applied = want; renderer.setPixelRatio(base() * want);
  }
  function reset() { scale = 1; good = 0; wait = 2; t = 0; apply(); }
  function tick(ms) {
    ema += (Math.min(ms, 250) - ema) * 0.08;
    if (!HOST.S.dynRes) { if (scale !== 1) { scale = 1; apply(); } return; }
    if (typeof HOST.playing !== 'undefined' && !HOST.playing) { if (scale !== 1) { scale = 1; apply(); } return; }   // title panorama is capped at 30 fps by design
    if (typeof HOST.paused !== 'undefined' && HOST.paused) return;                                                   // paused redraws at 5 fps by design
    if ((t += ms) < 350) return; t = 0;
    const tms = 1000 / (+HOST.S.dynResTarget || 60), min = Math.max(0.5, Math.min(1, +HOST.S.dynResMin || 0.65));
    let drop = 0;
    if (ema > tms * 2.2) drop = 0.15; else if (ema > tms * 1.5) drop = 0.10; else if (ema > tms * 1.1) drop = 0.05;
    if (drop > 0 && scale > min) { scale = Math.max(min, scale - drop); if (good > 0) wait = Math.min(16, wait * 2); good = 0; apply(); }
    else if (ema < tms * 1.04 && scale < 1) { if ((good += 0.5) >= wait) { scale = Math.min(1, scale + 0.05); good = 0; apply(); } }
    else good = 0;
  }
  return { tick, reset, apply, setAq(v) { aqScale = v; apply(); }, get scale() { return applied; }, get ms() { return ema; } };
})();
// Auto quality: once a second, compare the frame rate with the target. Three slow seconds in a row step the shader preset one
// level down (then the render scale: 85%, 70%); ten good seconds step back up, never above the level the player chose.
const AQ = (() => {
  const LADDER = ['off', 'low', 'medium', 'high', 'ultra'];
  let t = 0, frames = 0, slow = 0, fine = 0, cool = 0, upWait = 10, lastUp = false, level = null;   // level: index into LADDER, or +x for scale steps below 'off'
  let baseRenderer = HOST.S.renderer;
  const baseIdx = () => { const b = HOST.S.aqBase || HOST.S.shaderQuality; return b === 'custom' ? 3 : Math.max(0, LADDER.indexOf(b)); };
  function setPreset(name) {
    const keepWater = HOST.S.waterFancy;   // the player asked for shader water: auto quality must not silently drop it
    if (name === 'custom' && HOST.S.aqSnap) Object.assign(HOST.S, HOST.S.aqSnap);
    else { const p = HOST.SHADER_Q[name]; if (p) Object.assign(HOST.S, p); }
    HOST.S.waterFancy = keepWater;
    HOST.S.shaderQuality = name; HOST.S.shadowRes = +HOST.S.shadowRes; HOST.saveSettings();
  }
  function cur() { if (level !== null) return level; const i = LADDER.indexOf(HOST.S.shaderQuality); return i < 0 ? 3 : i; }
  function step(dir) {
    if (!HOST.S.aqBase) { HOST.S.aqBase = HOST.S.shaderQuality; baseRenderer = HOST.S.renderer; }   // remember the ceiling on first adjustment
    let l = cur() + dir;   // levels below 0: -1 = 85% scale, -2 = 70% scale
    if (l < -2 || l > baseIdx()) return false;
    if (l < 0 && HOST.S.dynRes) return false;   // dynamic resolution already owns render scale: don't stack the two
    if (dir < 0 && l === 0 && baseRenderer === 'shaders') return false;   // keep shaders: never auto-switch a shader choice to raster
    if (dir < 0 && HOST.S.shaderQuality === 'custom') { HOST.S.aqBase = 'custom'; HOST.S.aqSnap = Object.fromEntries([...HOST.SHADER_Q_KEYS].map(k => [k, HOST.S[k]])); }
    level = l;
    PERF.setAq(l >= 0 ? 1 : l === -1 ? 0.85 : 0.7);
    if (l >= 0) setPreset(l === baseIdx() && HOST.S.aqBase === 'custom' ? 'custom' : LADDER[l]);
    HOST.toast('Auto quality: ' + (l >= 0 ? (HOST.S.shaderQuality === 'off' ? 'shaders off' : 'shaders ' + HOST.S.shaderQuality) : 'render scale ' + (l === -1 ? '85%' : '70%')), '⚙');
    return true;
  }
  function toggled() {
    t = frames = slow = fine = 0; cool = 2; upWait = 10; level = null;
    if (HOST.S.autoQuality) { if (!HOST.S.aqBase) HOST.S.aqBase = HOST.S.shaderQuality; baseRenderer = (HOST.SHADER_Q[HOST.S.aqBase] && HOST.SHADER_Q[HOST.S.aqBase].renderer) || HOST.S.renderer; }
    else { PERF.setAq(1); if (HOST.S.aqBase && HOST.S.aqBase !== HOST.S.shaderQuality) setPreset(HOST.S.aqBase); }
  }
  function tick(ms) {
    if (!HOST.S.autoQuality || !HOST.playing || HOST.paused) { t = frames = 0; return; }
    frames++; if ((t += ms) < 1000) return;
    const fps = frames * 1000 / t; t = frames = 0;
    if (cool > 0) { cool--; return; }
    const tgt = +HOST.S.aqTarget || 60;
    if (fps < tgt * 0.85) { fine = 0; if (++slow >= 3) { slow = 0; if (step(-1)) { cool = 3; if (lastUp) upWait = Math.min(60, upWait * 2); lastUp = false; } } }
    else if (fps >= tgt * 0.95) { slow = 0; if (++fine >= upWait) { fine = 0; if (step(1)) { cool = 3; lastUp = true; } } }
    else { slow = 0; fine = 0; }
  }
  return { tick, toggled };
})();
