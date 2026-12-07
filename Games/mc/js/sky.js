'use strict';
// Physically-inspired sky: analytic Rayleigh + Mie single scattering (Kasten-Young air mass),
// sun & moon disks, twinkling procedural stars, raymarched volumetric cloud slab.
// The same atmosphere model is mirrored in JS (SKY.evalSRGB) so fog / ambient colours match the dome.
const SKY = (() => {
  const BR = [5.5e-6 * 8000, 13.0e-6 * 8000, 22.4e-6 * 8000]; // Rayleigh optical depth at zenith
  const BM = 21e-6 * 1200 * 1.1;                              // Mie optical depth at zenith
  const SUN_I = 22.0, EXPOSURE = 1.3;
  // raster grade: the per-channel exp tonemap washes the (cyan-ish) physical sky to near white; push it bluer + more saturated
  const RGRADE = [0.88, 0.96, 1.12], RSAT = 1.45;
  const NIGHT = [0.0025, 0.0045, 0.011];

  const airMass = mu => { mu = Math.max(mu, -0.08); const z = Math.acos(Math.min(1, mu)) * 57.29578; return 1 / (Math.max(mu, 0) + 0.50572 * Math.pow(Math.max(96.07995 - z, 0.5), -1.6364)); };
  const phaseR = c => 0.0596831 * (1 + c * c);
  const phaseM = (c, g) => { const g2 = g * g; return Math.min(0.0795775 * (1 - g2) / Math.pow(1 + g2 - 2 * g * c, 1.5), 40); };

  // linear HDR radiance for view elevation cosine muV, cos angle to sun cT, sun elevation muS
  function radiance(muV, cT, muS, out) {
    const mv = airMass(Math.max(muV, 0.0)), ms = airMass(muS);
    const fade = sstepS(-0.12, 0.02, muS);
    const pr = phaseR(cT), pm = phaseM(cT, 0.76);
    for (let i = 0; i < 3; i++) {
      const ext = BR[i] + BM;
      const Ts = Math.exp(-ext * ms);
      out[i] = SUN_I * fade * Ts * (BR[i] * pr + BM * pm) / ext * (1 - Math.exp(-ext * mv)) + NIGHT[i];
    }
    return out;
  }
  function sstepS(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  const tmp = [0, 0, 0];
  // raster-space (display) colour: same tonemap as the shader's raster path
  function evalSRGB(muV, cT, muS, color) {
    radiance(muV, cT, muS, tmp);
    const f = i => Math.pow(1 - Math.exp(-tmp[i] * RGRADE[i] * EXPOSURE), 1 / 2.2);
    const r = f(0), g = f(1), b = f(2), l = r * 0.3 + g * 0.5 + b * 0.2, k = RSAT;
    return color.setRGB(Math.max(0, l + (r - l) * k), Math.max(0, l + (g - l) * k), Math.max(0, l + (b - l) * k));
  }
  // sun colour after atmospheric transmittance (linear, normalised-ish)
  function sunTransmittance(muS, color) {
    const ms = airMass(muS);
    return color.setRGB(Math.exp(-(BR[0] + BM) * ms), Math.exp(-(BR[1] + BM) * ms), Math.exp(-(BR[2] + BM) * ms));
  }

  // ---- per-frame JS-side state, exposed to the shader via getter uniforms (three reads .value every frame) ----
  const wx = new THREE.Vector4(0, 0, 0, 0); // cloudCover, rain, flash, rainbow
  let lastNow = 0, lastBiomeT = -1e9, cold = 0, aur = 0, wet = 0, dayIdx = 0, lastTime = -1, moonPh = 0.5;
  // round 4: per-day sunset palette, eclipses, comets, horizon haze
  const tint = new THREE.Vector4(1, 0.6, 0.35, 0.5);   // rgb palette, strength
  const ecl = new THREE.Vector4(0, 0, 0, 0);           // solar active, occluder offset, totality, lunar
  const comet = new THREE.Vector4(0, 1, 0, 0);         // head direction, strength
  const haze = new THREE.Vector4(0, 0, 0, 0);          // mist, dust, blizzard
  const hsh = n => { const x = Math.sin(n * 91.345 + 47.853) * 43758.5453; return x - Math.floor(x); };
  const PALETTES = [[1.0, 0.55, 0.3], [1.0, 0.5, 0.7], [0.75, 0.5, 1.0], [1.0, 0.8, 0.4], [1.0, 0.4, 0.3], [0.9, 0.55, 0.85]];
  let palDay = -1;
  const force = { solar: false, lunar: false, comet: false }; // debug: SKY.force.solar = true
  function dayFx() {
    palDay = dayIdx;
    const p = PALETTES[Math.floor(hsh(dayIdx) * PALETTES.length) % PALETTES.length];
    tint.set(p[0], p[1], p[2], 0.35 + 0.5 * hsh(dayIdx + 9.1));
    const ca = hsh(dayIdx * 1.3 + 4.2) * 6.2831853, ce = 0.3 + 0.35 * hsh(dayIdx + 2.7);
    comet.set(Math.cos(ca) * Math.cos(ce), Math.sin(ce), Math.sin(ca) * Math.cos(ce), (force.comet || hsh(dayIdx * 1.7 + 0.3) < 0.12) ? 1 : 0);
  }
  function upd() {
    const now = performance.now();
    if (now - lastNow < 15) return;
    const dt = Math.min(0.5, (now - lastNow) / 1000); lastNow = now;
    const w = (typeof WEATHER !== 'undefined' && WEATHER) ? WEATHER : null;
    const num = v => (typeof v === 'number' && isFinite(v)) ? Math.min(1, Math.max(0, v)) : 0;
    const cover = w ? num(w.cloudCover) : 0, rain = w ? num(w.rain) : 0, flash = w ? num(w.flash) : 0;
    wet = Math.max(rain, wet - dt / 70);
    const bow = Math.max(0, Math.min(1, wet * 1.3 - rain * 2.2));
    wx.set(cover, rain, flash, bow);
    if (now - lastBiomeT > 400) {
      lastBiomeT = now;
      try {
        if (typeof surface === 'function' && typeof player !== 'undefined' && player && player.pos) {
          const b = surface(Math.floor(player.pos.x), Math.floor(player.pos.z)).b;
          cold = (b === 'snow' || b === 'frozen_ocean') ? 1 : 0;
        }
      } catch (e) {}
    }
    const rare = Math.max(0, Math.sin(now / 1000 / 97) * Math.sin(now / 1000 / 41 + 1.3)) * 0.35;
    const tgt = (cold ? 1 : rare) * (1 - 0.85 * cover);
    aur += (tgt - aur) * Math.min(1, dt * 0.4);
    try {
      if (typeof time === 'number') {
        if (lastTime >= 0 && time < lastTime - 0.5) dayIdx++;
        lastTime = time;
        moonPh = (((dayIdx + time) / 8) % 1 + 1) % 1;
      } else moonPh = (now / 1000 / 1600) % 1;
    } catch (e) {}
    if (palDay !== dayIdx) dayFx();
    comet.w = (force.comet || hsh(dayIdx * 1.7 + 0.3) < 0.12) ? 1 : 0;
    const tm = typeof time === 'number' ? time : 0.25;
    // solar eclipse around noon on rare days; lunar eclipse around midnight
    const solarDay = force.solar || (dayIdx > 1 && hsh(dayIdx * 3.1 + 0.7) < 0.05);
    const lunarDay = force.lunar || (dayIdx > 1 && hsh(dayIdx * 5.7 + 1.9) < 0.07);
    const off = (tm - 0.25) / 0.025;
    if (solarDay && Math.abs(off) < 1.3) { const tot = Math.max(0, 1 - Math.abs(off) * 1.6); ecl.set(1, off, tot * tot * (3 - 2 * tot), ecl.w); }
    else ecl.set(0, 0, 0, ecl.w);
    const offL = (tm - 0.75) / 0.04;
    ecl.w = lunarDay ? Math.max(0, Math.min(1, 1.4 - Math.abs(offL) * 1.4)) : 0;
    if (lunarDay && Math.abs(offL) < 1.2) moonPh = 0.5;
    if (w) haze.set(num(w.mist), num(w.dust), num(w.blizzard), 0); else haze.set(0, 0, 0, 0);
  }

  const vertexShader = `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const fragmentShader = `
#ifndef CLOUDPASS
#define CLOUDPASS 0
#endif
#ifndef CLOUDTEX
#define CLOUDTEX 0
#endif
uniform sampler2D tClouds; uniform vec2 uCloudSize; uniform vec2 uViewPx; uniform sampler2D tPrevDepth; uniform float uMaskOn;
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform float uGlow;
uniform float uHDR; uniform float uTime; uniform float uAng; uniform float uClouds; uniform float uDrift;
uniform vec3 uCam; uniform vec3 uSunT; uniform vec3 uMoonT;
uniform vec4 uWx; uniform float uAur; uniform float uMoonPh;
uniform vec4 uTint; uniform vec4 uEcl; uniform vec4 uComet; uniform vec4 uHaze; uniform float uDay;
varying vec3 vDir;
const vec3 BR = vec3(${BR.map(v => v.toFixed(5)).join(',')});
const float BM = ${BM.toFixed(5)};
const float SUN_I = ${SUN_I.toFixed(2)};
const vec3 NIGHT = vec3(${NIGHT.join(',')});
float airMass(float mu){ mu = max(mu, -0.08); float z = acos(min(mu, 1.0)) * 57.29578;
  return 1.0 / (max(mu, 0.0) + 0.50572 * pow(max(96.07995 - z, 0.5), -1.6364)); }
float phaseM(float c, float g){ float g2 = g*g; float d = max(1.0 + g2 - 2.0*g*c, 1e-4);
  return min(0.0795775 * (1.0 - g2) / (d * sqrt(d)), 40.0); }   // pow(d, 1.5) as d * sqrt(d)
vec3 atmo(vec3 d, vec3 s, float inten, vec3 Ts, vec3 os){
  // Ts is the per-direction transmittance: the sun's and the moon's are per-frame constants on the CPU (uSunT / uMoonT).
  // os is the shared (1 - exp(-ext * mv)) / ext term: both light terms look along the same view ray, so the CPU-side
  // air mass and the three exp() calls it needs are evaluated once for both.
  float cT = dot(d, s);
  vec3 sc = BR * (0.0596831 * (1.0 + cT*cT)) + BM * phaseM(cT, 0.76);
  return inten * smoothstep(-0.12, 0.02, s.y) * Ts * sc * os;
}
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.0,0.0)), f.x), mix(h21(i+vec2(0.0,1.0)), h21(i+vec2(1.0,1.0)), f.x), f.y); }
float vnoise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = mix(mix(h31(i), h31(i+vec3(1.0,0.0,0.0)), f.x), mix(h31(i+vec3(0.0,1.0,0.0)), h31(i+vec3(1.0,1.0,0.0)), f.x), f.y);
  float b = mix(mix(h31(i+vec3(0.0,0.0,1.0)), h31(i+vec3(1.0,0.0,1.0)), f.x), mix(h31(i+vec3(0.0,1.0,1.0)), h31(i+vec3(1.0,1.0,1.0)), f.x), f.y);
  return mix(a, b, f.z); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
// cloud base: 3 octaves (4th is 1/16 amplitude at 8x frequency - below the nearest-filtered cloud scale) renormalised to fbm's range
float fbmC(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s * 1.0714; }
// shadow-probe tap: the light direction only needs coarse density, 2 octaves renormalised
float fbmL(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 2; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s * 1.25; }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise3(p); p = p * 2.07 + vec3(17.1, 9.3, 5.7); a *= 0.5; } return s; }
const float CB = 140.0, CT = 164.0, CI = 420.0;
float cloudDenL(vec3 p){
  vec2 q = (p.xz + vec2(uDrift, 0.0)) * 0.0065;
  float base = fbmL(q) + 0.3 * vnoise(q * 5.3 + uTime * 0.02);
  float cov = base - mix(0.54, 0.2, uWx.x);
  float hN = (p.y - CB) / (CT - CB);
  float shape = smoothstep(0.0, 0.25, hN) * smoothstep(1.0, 0.45, hN);
  return clamp(cov * 2.6 * shape - hN * 0.25, 0.0, 1.0);
}
float cloudDen(vec3 p, float detail){
  vec2 q = (p.xz + vec2(uDrift, 0.0)) * 0.0065;
  float base = fbmC(q) + 0.3 * vnoise(q * 5.3 + uTime * 0.02);
  float cov = base - mix(0.54, 0.2, uWx.x);
  float hN = (p.y - CB) / (CT - CB);
  float shape = smoothstep(0.0, 0.25, hN) * smoothstep(1.0, 0.45, hN);
  float dd = cov * 2.6 * shape - hN * 0.25;
  if (detail > 0.5 && dd > 0.0 && dd < 0.4) dd -= (vnoise(p.xz * 0.06 + vec2(p.y * 0.09 + uTime * 0.15, uDrift * 0.004)) - 0.3) * 0.2;
  return clamp(dd, 0.0, 1.0);
}
vec3 spectrum(float x){ x = clamp(x, 0.0, 1.0);
  return clamp(vec3(1.5 - abs(x * 4.0 - 0.8), 1.5 - abs(x * 4.0 - 2.0), 1.5 - abs(x * 4.0 - 3.2)), 0.0, 1.0); }
vec3 starLayer(vec3 rd, float sc, float thr){
  vec3 sp = rd * sc, cell = floor(sp);
  float hs = h31(cell);
  if (hs < thr) return vec3(0.0);
  vec3 jit = vec3(h31(cell + 7.1), h31(cell + 3.7), h31(cell + 1.3)) * 0.6 + 0.2;
  float dd = length(fract(sp) - jit);
  float mag = pow(max(h31(cell + 5.3), 0.0), 5.0);
  float tw = 0.65 + 0.35 * sin(uTime * (2.0 + hs * 6.0) + hs * 80.0);
  float tp = h31(cell + 11.0);
  vec3 c = tp < 0.15 ? vec3(0.6, 0.72, 1.0) : (tp < 0.55 ? vec3(0.92, 0.95, 1.0) : (tp < 0.85 ? vec3(1.0, 0.92, 0.75) : vec3(1.0, 0.7, 0.5)));
  return c * (0.35 + 3.0 * mag) * tw * smoothstep(0.1 + 0.1 * mag, 0.0, dd);
}
void main(){
#if CLOUDPASS
  // half-res cloud pass: skip texels that showed no sky last frame within +-8 full-res pixels (the full-res sky pass
  // raymarches any pixel whose four cloud texels were all skipped, so a stale mask only costs time, never correctness)
  if (uMaskOn > 0.5) {
    vec2 su = gl_FragCoord.xy / uCloudSize, px = 8.0 / uViewPx;
    float sk = max(max(texture2D(tPrevDepth, su).r, texture2D(tPrevDepth, su + px).r), max(texture2D(tPrevDepth, su - px).r,
               max(texture2D(tPrevDepth, su + vec2(px.x, -px.y)).r, texture2D(tPrevDepth, su + vec2(-px.x, px.y)).r)));
    if (sk < 0.99999) { gl_FragColor = vec4(0.0, 0.0, 0.0, -1.0); return; }
  }
#endif
  vec3 d = normalize(vDir);
  vec3 s = normalize(uSunDir);
  vec3 m = -s;
  float cover = uWx.x, rain = uWx.y, flash = uWx.z;
  vec3 dv = vec3(d.x, max(d.y, 0.0), d.z);
  vec3 dn = normalize(dv + vec3(0.0, 0.001, 0.0));
  float skyMv = airMass(max(dn.y, 0.0));
  vec3 ext = BR + BM;
  vec3 os = (1.0 - exp(-ext * skyMv)) / ext;
  vec3 col = atmo(dn, s, SUN_I, uSunT, os);
  if (m.y > -0.12) col += atmo(dn, m, SUN_I * 0.012, uMoonT, os) * vec3(0.8, 0.9, 1.1);
  col += NIGHT * (1.0 + 1.5 * (1.0 - d.y));
  // overcast: desaturate and dim the sky
  float oc = clamp(cover * 0.55 + rain * 0.35, 0.0, 0.9);
  col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * 0.75, oc);
  // per-day sunrise / sunset palette (pink, orange, purple, gold...)
  float sset = smoothstep(0.4, 0.0, abs(s.y)) * smoothstep(-0.22, -0.02, s.y);
  if (sset > 0.001) {
    vec3 dh = normalize(vec3(d.x, 0.0, d.z) + vec3(1e-4, 0.0, 0.0));
    vec3 sh = normalize(vec3(s.x, 0.0, s.z) + vec3(1e-4, 0.0, 0.0));
    float toward = pow(max(dot(dh, sh) * 0.5 + 0.5, 0.0), 2.0);
    float wgt = sset * (0.35 + 0.65 * toward) * (1.0 - smoothstep(0.0, 0.6, d.y));
    vec3 tn = uTint.rgb / max(dot(uTint.rgb, vec3(0.3, 0.5, 0.2)), 0.05);
    col = mix(col, col * tn, clamp(wgt * uTint.a * (1.0 - oc), 0.0, 1.0));
  }
  // solar eclipse darkens the sky
  col *= 1.0 - 0.88 * uEcl.z;
  // horizon haze: morning mist, sandstorm, blizzard whiteout
  float hz = 1.0 - smoothstep(-0.05, 0.45, d.y);
  float lumC = dot(col, vec3(0.3, 0.5, 0.2));
  col = mix(col, vec3(lumC) * vec3(1.05, 1.05, 1.1), clamp(uHaze.x * hz * 0.6 + uHaze.z * (0.4 + 0.6 * hz) * 0.85, 0.0, 1.0));
  col = mix(col, vec3(lumC) * vec3(1.5, 1.0, 0.55), clamp(uHaze.y * (0.5 + 0.5 * hz) * 0.85, 0.0, 1.0));
  float night = 1.0 - smoothstep(-0.25, 0.05, s.y);
  night = max(night, uEcl.z * 0.85);
  float horizFade = smoothstep(-0.02, 0.2, d.y);
  vec3 celest = vec3(0.0);
#if !CLOUDPASS
  // ---- night sky: milky way, nebulae, stars, shooting stars, aurora ----
  // NIGHT: this body is compiled out while the sun is up (it is scaled by the night term, which is ~0 then):
  // the aurora loop and the star fields would otherwise still be paid for by a software rasteriser all day.
#if NIGHTSKY
  if (night > 0.01 && d.y > -0.05) {
    float ca = cos(uAng), sa = sin(uAng);
    vec3 rd = vec3(ca*d.x + sa*d.y, -sa*d.x + ca*d.y, d.z);
    vec3 nMW = normalize(vec3(0.25, 0.35, 0.9));
    float bl = dot(rd, nMW);
    float core = exp(-bl * bl * 14.0);
    vec3 night3 = vec3(0.0);
    if (core > 0.01) {
      float n1 = fbm3(rd * 3.0);
      float n2 = fbm3(rd * 8.0 + 3.1);
      float bulge = pow(max(0.5 + 0.5 * dot(rd, normalize(cross(nMW, vec3(0.0, 1.0, 0.0)))), 0.0), 3.0);
      float band = core * smoothstep(0.2, 0.8, n1) * (0.5 + 1.2 * bulge);
      float rift = exp(-bl * bl * 110.0) * smoothstep(0.35, 0.65, n2);
      vec3 mwCol = mix(vec3(0.55, 0.62, 0.95), vec3(1.0, 0.86, 0.7), bulge);
      float nb = vnoise3(rd * 5.0 + 11.0);
      vec3 neb = vec3(0.95, 0.3, 0.55) * smoothstep(0.55, 0.85, nb) + vec3(0.25, 0.45, 1.0) * smoothstep(0.6, 0.9, 1.0 - nb) * smoothstep(0.4, 0.7, n2);
      night3 += (mwCol * band * (1.0 - 0.85 * rift) + neb * core * 0.45 * n1) * 0.07;
    }
    night3 += starLayer(rd, 180.0, 0.984 - core * 0.012);
    night3 += starLayer(rd, 75.0, 0.993) * 1.3;
    // shooting star (world space, does not rotate with the sky)
    float slot = floor(uTime / 3.0);
    if (h21(vec2(slot, 7.7)) > 0.62) {
      float ph = fract(uTime / 3.0) * 3.0;
      if (ph < 0.9) {
        vec3 c0 = normalize(vec3(h21(vec2(slot, 1.0)) * 2.0 - 1.0, 0.35 + 0.55 * h21(vec2(slot, 2.0)), h21(vec2(slot, 3.0)) * 2.0 - 1.0));
        vec3 tg = normalize(cross(c0, vec3(0.0, 1.0, 0.0)) + vec3(1e-3, 0.0, 0.0));
        tg = normalize(tg * (h21(vec2(slot, 4.0)) > 0.5 ? 1.0 : -1.0) + vec3(0.0, -0.4, 0.0));
        float pr = ph / 0.9;
        float head = pr * 0.4;
        vec3 rel = d - c0;
        float al = dot(rel, tg);
        float pp = length(rel - tg * al);
        float tail = smoothstep(head - 0.14, head, al) * step(al, head);
        night3 += vec3(0.9, 0.95, 1.0) * tail * smoothstep(0.003, 0.0, pp) * sin(pr * 3.14159) * 3.0;
      }
    }
    celest += night3 * night * horizFade * (1.0 - 0.9 * cover);
    // aurora borealis: stacked ridged-noise curtains
    float aStr = uAur * night;
    if (aStr > 0.01 && d.y > 0.02) {
      vec3 aurC = vec3(0.0);
      for (int i = 0; i < 14; i++) {
        float fi = float(i);
        vec2 uv = d.xz / (d.y * 1.6 + 0.12) * (1.0 + fi * 0.045);
        float w1 = vnoise(uv * 0.5 + vec2(uTime * 0.03, 0.0));
        float w2 = vnoise(uv * vec2(0.22, 0.8) + vec2(w1 * 1.6, uTime * 0.02));
        float r = pow(max(1.0 - abs(w2 * 2.0 - 1.0), 0.0), 10.0);
        vec3 ac = mix(vec3(0.1, 1.0, 0.45), vec3(0.65, 0.2, 0.95), smoothstep(3.0, 13.0, fi));
        aurC += ac * r * (1.0 - fi / 15.0);
      }
      float flick = 0.75 + 0.25 * sin(uTime * 0.7 + d.x * 3.0);
      celest += aurC * 0.018 * aStr * flick * smoothstep(0.02, 0.2, d.y) * smoothstep(1.0, 0.45, d.y);
    }
  }
#endif
  // ---- bright planets near the horizon at dusk/dawn (follow the ecliptic) ----
  float twi = 1.0 - smoothstep(-0.02, 0.12, s.y);
  if (twi > 0.01 && d.y > -0.02) {
    float a2 = uAng + 0.8 + fract(uDay * 0.037) * 1.4;
    vec3 p1 = normalize(vec3(cos(uAng - 0.55), sin(uAng - 0.55), 0.25));
    vec3 p2 = normalize(vec3(cos(a2), sin(a2), 0.25));
    float l1 = length(d - p1), l2 = length(d - p2);
    float g1 = smoothstep(0.0032, 0.0, l1) * 2.2 + exp(-l1 * 260.0) * 0.12;
    float g2 = smoothstep(0.0026, 0.0, l2) * 1.2 + exp(-l2 * 300.0) * 0.06;
    celest += (vec3(1.0, 0.97, 0.9) * g1 + vec3(1.0, 0.88, 0.72) * g2) * twi * horizFade * (1.0 - 0.9 * cover);
  }
  // ---- rare comet with a tail pointing away from the sun ----
  if (uComet.w > 0.01 && night > 0.01 && d.y > -0.02) {
    vec3 ch = normalize(uComet.xyz);
    vec3 aw = ch - s;
    vec3 ta = normalize(aw - ch * dot(aw, ch) + vec3(0.0, 1e-4, 0.0));
    vec3 rel = d - ch;
    float al = dot(rel, ta);
    float pp = length(rel - ta * al);
    float hd = smoothstep(0.005, 0.0, length(rel)) * 2.0 + exp(-length(rel) * 110.0) * 0.35;
    float tl = step(0.0, al) * exp(-al * 5.0) * smoothstep(0.004 + al * 0.09, 0.0, pp) * smoothstep(0.4, 0.0, al);
    celest += (vec3(0.85, 0.95, 1.0) * hd + vec3(0.55, 0.8, 1.0) * tl * 0.55) * uComet.w * night * horizFade * (1.0 - 0.9 * cover);
  }
  // ---- sun: hot core, square disk, corona ----
  vec3 up0 = abs(s.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 sx = normalize(cross(up0, s));
  vec3 sy = cross(s, sx);
  float cs = dot(d, s);
  float sunVis = horizFade * (1.0 - 0.9 * max(cover, rain));
  if (cs > 0.0) {
    vec2 uv = vec2(dot(d, sx), dot(d, sy)) / cs;
    float box = max(abs(uv.x), abs(uv.y));
    float disk = smoothstep(0.052, 0.046, box);
    float hot = smoothstep(0.035, 0.0, length(uv));
    float occ = 0.0;
    if (uEcl.x > 0.5) { vec2 ou = uv - vec2(uEcl.y * 0.1, uEcl.y * 0.025); occ = smoothstep(0.05, 0.046, max(abs(ou.x), abs(ou.y))); }
    celest += uSunT * (disk + hot * 0.8) * (1.0 - occ) * (uHDR > 0.5 ? 6.0 : 4.0) * sunVis; // toned down when looked at; lighting uses separate uniforms
    float eg = 1.0 - 0.9 * uEcl.z;
    celest += uSunT * exp(-box * 28.0) * 0.55 * uGlow * sunVis * eg;
    celest += uSunT * (exp(-box * 9.0) * 0.12 + (max(cs, 0.0) > 0.98 ? pow(cs, 600.0) : 0.0) * 0.6) * sunVis * eg;
    celest += vec3(0.9, 0.95, 1.0) * exp(-max(box - 0.05, 0.0) * 30.0) * step(0.05, box) * 0.5 * uEcl.z * sunVis; // corona at totality
  }
  // ---- moon: blocky disk with phases + earthshine ----
  float cm = dot(d, m);
  if (cm > 0.0) {
    vec2 uv = vec2(dot(d, sx), dot(d, sy)) / cm;
    float box = max(abs(uv.x), abs(uv.y));
    float disk = smoothstep(0.036, 0.032, box);
    vec2 px = floor((uv / 0.036) * 4.0 + 4.0);
    float crat = 0.75 + 0.25 * h21(px);
    float xq = (px.x + 0.5) / 4.0 - 1.0;
    float yq = (px.y + 0.5) / 4.0 - 1.0;
    float term = cos(uMoonPh * 6.2831853) * sqrt(max(1.0 - yq * yq * 0.5, 0.0));
    float lit = uMoonPh < 0.5 ? step(term, xq) : step(xq, -term);
    float illum = 0.5 - 0.5 * cos(uMoonPh * 6.2831853);
    float moonVis = horizFade * (1.0 - 0.85 * max(cover, rain));
    celest += mix(vec3(0.85, 0.9, 1.0), vec3(0.55, 0.16, 0.07), uEcl.w) * disk * crat * mix(0.05, 1.6, lit) * (1.0 - 0.6 * uEcl.w) * moonVis; // blood moon during lunar eclipse
    celest += vec3(0.5, 0.6, 0.8) * exp(-box * 18.0) * 0.12 * (0.25 + 0.75 * illum) * night * moonVis;
  }
#endif
  // ---- clouds: shared lighting ----
  vec3 sunL = uSunT * (s.y > -0.05 ? 3.0 * smoothstep(-0.05, 0.15, s.y) : 0.0) + vec3(0.03, 0.04, 0.07) * night;
  sunL *= 1.0 - 0.8 * rain;
  vec3 Ld = s.y > -0.05 ? s : m;
  float cth = dot(d, Ld);
  // multiple-scattering phase weights depend only on the view/light angle, not on the march step: hoist them out of the loop
  float phS1 = mix(phaseM(cth, 0.8), phaseM(cth, -0.25), 0.35);
  float phS2 = mix(phaseM(cth, 0.4), phaseM(cth, -0.125), 0.35);
  vec3 ambT = uTop * uTop * 0.9 + NIGHT * 3.0;
  ambT = mix(ambT, vec3(dot(ambT, vec3(0.3, 0.5, 0.2))) * 0.6, rain);
  vec3 flashC = vec3(0.75, 0.8, 1.0) * flash * 5.0;
  // high thin cirrus streaks
  float ciA = 0.0;
  vec3 ciC = vec3(0.0);
#if !CLOUDPASS
  if (uClouds > 0.5 && d.y > 0.02 && uCam.y < CI) {
    float tc = (CI - uCam.y) / d.y;
    if (tc < 6000.0) {
      vec2 p2 = (uCam.xz + d.xz * tc + vec2(uDrift * 2.5, 0.0)) * 0.0012;
      float wv = vnoise(p2 * 0.7 + 3.0);
      float st = fbm(vec2(p2.x + wv * 1.5, p2.y * 5.0));
      ciA = smoothstep(0.52, 0.85, st) * smoothstep(0.2, 0.7, wv + 0.2) * 0.55 * (1.0 - 0.6 * rain) * exp(-tc * 0.00035);
      ciC = sunL * (phaseM(cth, 0.7) * 1.5 + 0.35) + ambT * 0.9 + flashC * 0.3;
    }
  }
#endif
  // volumetric cumulus slab
  float Tr = 1.0;
  vec3 cl = vec3(0.0);
  bool cDone = false;
#if CLOUDTEX
  // shader renderer: the slab (scattered light incl. aerial perspective in rgb, transmittance in a) was marched at half
  // resolution (CLOUDPASS above); bilinear over the four texels around this pixel, skipping texels the pass left empty (a < 0)
  {
    vec2 hp = gl_FragCoord.xy / uViewPx * uCloudSize - 0.5, i0 = floor(hp), f = hp - i0;
    vec4 t00 = texture2D(tClouds, (i0 + 0.5) / uCloudSize), t10 = texture2D(tClouds, (i0 + vec2(1.5, 0.5)) / uCloudSize);
    vec4 t01 = texture2D(tClouds, (i0 + vec2(0.5, 1.5)) / uCloudSize), t11 = texture2D(tClouds, (i0 + 1.5) / uCloudSize);
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    w *= step(0.0, vec4(t00.a, t10.a, t01.a, t11.a));
    float ws = w.x + w.y + w.z + w.w;
    if (ws > 1e-3) { vec4 cc = (t00 * w.x + t10 * w.y + t01 * w.z + t11 * w.w) / ws; cl = cc.rgb; Tr = cc.a; cDone = true; }
  }
#endif
  if (!cDone && uClouds > 0.5 && abs(d.y) > 0.01) {
    float t0 = (CB - uCam.y) / d.y, t1 = (CT - uCam.y) / d.y;
    float ta = max(min(t0, t1), 0.0), tb = max(t0, t1);
    tb = min(tb, ta + 400.0);
    if (tb > ta && ta < 3000.0) {
      const int N = 7;   // 7 steps over a 24-block slab (with per-pixel jitter) still reads as a smooth cloud volume
      float dt = (tb - ta) / float(N);
      float jt = h21(gl_FragCoord.xy + fract(uTime) * 13.0);
      float ext = 0.09 * (1.0 + rain);
      for (int i = 0; i < N; i++) {
        vec3 p = uCam + d * (ta + (float(i) + jt) * dt);
        float den = cloudDen(p, 1.0);
        if (den > 0.001) {
          float hN = clamp((p.y - CB) / (CT - CB), 0.0, 1.0);
          float dl = cloudDenL(p + Ld * 10.0);   // coarse 2-octave density probe: the light term only needs a soft occluder estimate
          // multiple-scattering approximation (scattering octaves; the two phase weights are the hoisted constants above)
          float msc = exp(-dl * 2.2) * phS1 + 0.5 * exp(-dl * 0.88) * phS2;
          float powder = 1.0 - exp(-den * 5.0);
          vec3 amb = ambT * mix(0.35, 1.05, hN) * (1.0 - 0.3 * den);
          vec3 lum = sunL * msc * 4.2 * mix(1.0, powder, 0.5) + amb;
          lum += flashC * (0.35 + 0.65 * vnoise(p.xz * 0.004 + floor(uTime * 9.0))) * (1.0 - 0.5 * hN) * exp(-dl * 0.5);
          float a = 1.0 - exp(-den * dt * ext);
          cl += Tr * a * lum; Tr *= 1.0 - a;
          if (Tr < 0.03) break;
        }
      }
      float fd = exp(-ta * 0.0009);
      cl *= fd; Tr = mix(1.0, Tr, fd);
      cl += (1.0 - fd) * (1.0 - Tr) * col; // aerial perspective
    }
  }
#if CLOUDPASS
  gl_FragColor = vec4(cl, Tr);
  return;
#endif
  vec3 bg = col + celest * (1.0 - 0.85 * max(uHaze.y, uHaze.z));
  bg = bg * (1.0 - ciA) + ciC * ciA;
  col = bg * Tr + cl;
  // ---- rainbow around the antisolar point: 42 deg primary, ~51 deg secondary ----
  if (uWx.w > 0.01 && s.y > 0.02 && d.y > 0.0) {
    float th = degrees(acos(clamp(dot(d, -s), -1.0, 1.0)));
    float r1 = (th - 40.6) / 2.0;
    float r2 = (53.0 - th) / 3.0;
    vec3 rb = spectrum(1.0 - r1) * step(0.0, r1) * step(r1, 1.0) + spectrum(1.0 - r2) * step(0.0, r2) * step(r2, 1.0) * 0.4;
    rb += vec3(0.045) * smoothstep(30.0, 40.6, th) * step(th, 40.6);
    col += rb * uWx.w * 0.18 * uSunT * smoothstep(0.02, 0.15, s.y) * smoothstep(0.0, 0.08, d.y);
  }
  // below horizon: darkened horizon colour
  if (d.y < 0.0) col = mix(col, col * 0.35, smoothstep(0.0, 0.3, -d.y));
  if (uHDR > 0.5) {
    // shaders mode: richer, deeper blue (the physical Mie term reads milky once tonemapped); keep sun/clouds intact
    float sl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = max(mix(vec3(sl), col, 1.3), 0.0) * vec3(0.92, 0.97, 1.05);
    gl_FragColor = vec4(pow(max(col, 0.0) * 1.3, vec3(1.0 / 2.2)), 1.0);
  }
  else {
    vec3 rc = pow(max(1.0 - exp(-max(col, 0.0) * vec3(${RGRADE.join(',')}) * ${EXPOSURE.toFixed(2)}), 0.0), vec3(1.0 / 2.2));
    float rl = dot(rc, vec3(0.3, 0.5, 0.2));
    gl_FragColor = vec4(max(vec3(rl) + (rc - rl) * ${RSAT.toFixed(2)}, 0.0), 1.0);
  }
}`;

  function createMaterial() {
    return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      defines: { NIGHTSKY: 1 },   // main.js turns this off by day (see the night-sky block)
      uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: 0.3 },
        uHDR: { value: 0 }, uTime: { value: 0 }, uAng: { value: 0 }, uClouds: { value: 1 }, uDrift: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunT: { value: new THREE.Color(1, 1, 1) },
        uMoonT: { value: new THREE.Color(1, 1, 1) },
        uWx: { get value() { upd(); return wx; }, set value(v) {} },
        uAur: { get value() { upd(); return aur; }, set value(v) {} },
        uMoonPh: { get value() { upd(); return moonPh; }, set value(v) {} },
        uTint: { get value() { upd(); return tint; }, set value(v) {} },
        uEcl: { get value() { upd(); return ecl; }, set value(v) {} },
        uComet: { get value() { upd(); return comet; }, set value(v) {} },
        uHaze: { get value() { upd(); return haze; }, set value(v) {} },
        uDay: { get value() { upd(); return dayIdx; }, set value(v) {} },
        tClouds: { value: null }, uCloudSize: { value: new THREE.Vector2(1, 1) }, uViewPx: { value: new THREE.Vector2(1, 1) }, tPrevDepth: { value: null }, uMaskOn: { value: 0 } },
      vertexShader, fragmentShader });
  }
  // shader-renderer variants of a sky material, sharing its (live) uniforms: 'pass' = half-res cloud slab only (fx.js),
  // 'tex' = the full sky reading that slab back
  function createVariant(base, kind) {
    return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: kind === 'tex' ? base.depthTest : false, fog: false,
      defines: kind === 'pass' ? { NIGHTSKY: 0, CLOUDPASS: 1 } : { NIGHTSKY: base.defines.NIGHTSKY, CLOUDTEX: 1 },
      uniforms: base.uniforms, vertexShader, fragmentShader });
  }
  return { createMaterial, createVariant, evalSRGB, sunTransmittance, radiance, force, get dayIndex() { return dayIdx; }, get eclipse() { return ecl; } };

})();
