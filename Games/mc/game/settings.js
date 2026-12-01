'use strict';
// ================= SETTINGS =================
const DEF_SETTINGS = { rd: 6, fov: 75, sens: 1, renderer: 'raster', shadowRes: 2048, shadowDist: 72, bloom: true, godrays: true, ssao: true, ssaoRadius: 0.7, ssaoStrength: 0.85, haze: 0.6, bloomThreshold: 1.0, bloomStrength: 0.5, autoExposure: true, exposure: 1.35, chromatic: true, grain: true, fxaa: true, ao: true, clouds: true, fancyLeaves: true, bob: true, showFps: false, maxFps: 'vsync', volume: 0.8, music: true, musicVolume: 0.5, name: 'Player', weather: true, dof: false, motionBlur: false, lensDrops: true, ambient: true, lensFlare: true, taa: true, taaSharpen: 0.25, tonemap: 'aces', grade: 'natural', purkinje: true, fog: 0.35, fogHeight: 6, volumetric: true, ssr: true, ssgi: true, cloudShadows: true, contactShadows: true, sunGlare: true, hurtPulse: true, clarity: 0.3,
  // shader quality preset + fine-tuning (defaults reproduce the previous look exactly)
  shaderQuality: 'off', texDetail: 'enhanced', saturation: 1, contrast: 0, vignette: 1, glow: 1, waving: 1, waterWaves: 1, shadowSoft: 1,
  // water / mirrors / render caching
  waterFancy: true, waterPlanar: false, caustics: true, waterPhysics: false, puddles: true, puddleAmt: 1, mirrors: true, mirrorRes: 0.6, mirrorDepth: 2, mirrorPlanes: 2,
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
    clarity: 0, lensFlare: false, cloudShadows: false, contactShadows: false, chromatic: false, grain: false, dof: false, motionBlur: false, waving: 0.6, waterWaves: 0.6, glow: 0.8,
    waterFancy: false, waterPlanar: false, caustics: false, puddles: false, mirrorRes: 0.35, mirrorDepth: 1, mirrorPlanes: 1 },
  medium: { renderer: 'shaders', shadowRes: 2048, shadowDist: 64, shadowSoft: 0.8, ssao: true, ssaoStrength: 0.7, ssr: false, ssgi: false, taa: true, fxaa: true, bloom: true, bloomStrength: 0.5, godrays: true, volumetric: false, fxHalfRate: true, shadowStagger: 2,
    clarity: 0.2, lensFlare: true, cloudShadows: true, contactShadows: false, chromatic: true, grain: true, dof: false, motionBlur: false, waving: 1, waterWaves: 1, glow: 1,
    waterFancy: true, waterPlanar: false, caustics: true, puddles: true, mirrorRes: 0.5, mirrorDepth: 1, mirrorPlanes: 2 },
  high: { renderer: 'shaders', shadowRes: 2048, shadowDist: 72, shadowSoft: 1, ssao: true, ssaoStrength: 0.85, ssr: true, ssgi: true, taa: true, fxaa: true, bloom: true, bloomStrength: 0.5, godrays: true, volumetric: true, fxHalfRate: true, shadowStagger: 2,
    clarity: 0.3, lensFlare: true, cloudShadows: true, contactShadows: true, chromatic: true, grain: true, dof: false, motionBlur: false, waving: 1, waterWaves: 1, glow: 1,
    waterFancy: true, waterPlanar: false, caustics: true, puddles: true, mirrorRes: 0.6, mirrorDepth: 2, mirrorPlanes: 2 },
  ultra: { renderer: 'shaders', shadowRes: 4096, shadowDist: 112, shadowSoft: 1.3, ssao: true, ssaoStrength: 1.0, ssr: true, ssgi: true, taa: true, fxaa: true, bloom: true, bloomStrength: 0.65, godrays: true, volumetric: true, fxHalfRate: true, shadowStagger: 2,
    clarity: 0.4, lensFlare: true, cloudShadows: true, contactShadows: true, chromatic: true, grain: true, dof: false, motionBlur: false, waving: 1.2, waterWaves: 1.3, glow: 1.3,
    waterFancy: true, waterPlanar: true, caustics: true, puddles: true, mirrorRes: 1, mirrorDepth: 3, mirrorPlanes: 4 },
};
const SHADER_Q_KEYS = new Set(Object.values(SHADER_Q).flatMap(o => Object.keys(o)));
let S = { ...DEF_SETTINGS }, _savedSettings = {};
try { _savedSettings = JSON.parse(localStorage.getItem('bc_settings') || '{}') || {}; Object.assign(S, _savedSettings); } catch (e) {}
delete S.heatHaze; // removed effect: ignore it in old saved settings
try { if (!('shaderQuality' in JSON.parse(localStorage.getItem('bc_settings') || '{}'))) S.shaderQuality = S.renderer === 'raster' ? 'off' : 'custom'; } catch (e) {}
S.shadowRes = +S.shadowRes;
for (const k of ['ptQuality', 'ptBounces', 'ptSpp', 'ptScale', 'ptTexel', 'ptDenoise']) delete S[k];   // path tracer removed: drop its old saved settings
if (S.renderer === 'path') S.renderer = 'shaders';
function saveSettings() { try { localStorage.setItem('bc_settings', JSON.stringify(S)); } catch (e) {} }
// One-time FPS-first migration: profiles saved before the adaptive-resolution pass get the governor switched on (the user can
// still turn both off in Options). New profiles already have these defaults.
if (!_savedSettings.fpsGovernor) { S.dynRes = true; S.autoQuality = true; S.dynResTarget = 60; S.dynResMin = 0.65; S.waterFancy = true; S.fpsGovernor = 1; saveSettings(); }
