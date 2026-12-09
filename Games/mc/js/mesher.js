'use strict';
const scene = new THREE.Scene();
const atlasTex = new THREE.CanvasTexture(atlas);
atlasTex.magFilter = THREE.NearestFilter; atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false;

// aMat: 0 rough, 1 leaves (SSS), 2 plant bottom, 3 plant top, 4 semi-shiny (ores/stone bricks), 5 glossy (ice/glass/obsidian)
// invariant gl_Position: the shader renderer's depth pre-pass (fx.js scenePass) draws the same meshes with this shader and
// the main pass then only shades fragments at that depth; invariance makes both programs produce identical depths (checked
// once per program pair on the running GPU by the pre-pass self-test in fx.js, which turns the pre-pass off otherwise).
const chunkVS = `
invariant gl_Position;
attribute vec3 aLight; attribute float aMat; attribute vec3 aVar;
uniform float uTime; uniform float uMode;
uniform float uFogDensity; uniform float uFogHeight; uniform vec3 uSunDir;
varying vec2 vUv; varying vec3 vL; varying float vDepth; varying vec3 vWorld; varying float vMat; varying vec3 vVar; varying float vHF;
void main(){
  vUv = uv; vL = aLight; vMat = aMat; vVar = aVar;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // aMat 9 = flat flame quads (fire / campfire): near ones are drawn by the 3D flame system in decor.js instead
  if (aMat > 8.5 && aMat < 9.5 && distance(wp.xyz, cameraPosition) < 44.0) { vDepth = 0.0; vWorld = wp.xyz; gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp; vDepth = -mv.z; gl_Position = projectionMatrix * mv;
  // height fog + golden-hour damping are smooth, low-frequency terms: evaluating the two exp() per vertex (instead of per
  // fragment) is visually identical on 1-block faces and removes them from the hot fragment path
  float lowSunF = smoothstep(-0.04, 0.1, uSunDir.y) * (1.0 - smoothstep(0.18, 0.5, uSunDir.y));
  vHF = (1.0 - exp(-vDepth * uFogDensity * exp(-max(wp.y - uFogHeight, 0.0) * 0.08))) * 0.6 * (1.0 - 0.4 * lowSunF);
}`;
// uMode 0 = fast classic lighting, 1 = "shaders" (linear PBR-ish lighting, soft shadows, GGX specular, SSS foliage, water)
// aLight.z > 1.5 marks emissive faces (glowstone, lava, torch, lit furnace); real block light is 0..1.
const chunkFS = `
#define ATLAS_N ${ATLAS_N.toFixed(1)}
#define ATLAS_PX ${ATLAS_PX.toFixed(1)}
uniform sampler2D map; uniform float uDay; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform float uAlpha; uniform float uAlphaTest; uniform float uMinLight; uniform float uWater;
uniform float uMode; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uSkyTop; uniform vec3 uSkyHor;
uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowTexel; uniform float uTime;
uniform float uShadowSoft; uniform float uSpecular; uniform float uFogHeight; uniform float uFogDensity; uniform vec3 uTorchCol;
uniform float uWet; uniform float uPuddle; uniform float uRain; uniform float uSnow; uniform float uFlash; uniform float uSeaLevel; uniform float uWaterWave; uniform float uFoam; uniform float uGlow; uniform vec4 uPlayerLight; uniform vec3 uDimAmb;
// dynamic block lights (Options > Lighting): real point sources instead of a flat light level
uniform float uPointOn; uniform float uLightN; uniform float uFlicker; uniform float uBounce; uniform float uCaveFill; uniform vec3 uCaveCol;
uniform vec3 uLightPos[12]; uniform vec3 uLightCol[12]; uniform vec4 uLightMeta[12];
// display-space colours converted to linear once per frame on the CPU (pow per fragment removed from the hot path)
uniform vec3 uFogColorL; uniform vec3 uSkyHorL; uniform vec3 uSkyTopL; uniform vec3 uDimAmbL;
// mirrors: up to 4 planar reflection textures bound for the view being rendered (MIRROR below), projective texture matrices + world planes
uniform sampler2D uMirTex0; uniform sampler2D uMirTex1; uniform sampler2D uMirTex2; uniform sampler2D uMirTex3;
uniform mat4 uMirMat[4]; uniform vec4 uMirPlane[4]; uniform float uMirN;
uniform sampler2D tWSim; uniform vec4 uWSim; uniform float uWSimY;
// physically-based water (shader mode main view only): opaque scene colour + linear depth, planar sea reflection, caustics
uniform sampler2D tRefr; uniform float uRefrOn; uniform vec2 uViewSize; uniform mat4 uProjM;
uniform sampler2D tPlanar; uniform mat4 uPlanarMat; uniform float uPlanarY; uniform float uPlanarOn; uniform float uCaustics;
varying vec2 vUv; varying vec3 vL; varying float vDepth; varying vec3 vWorld; varying float vMat; varying vec3 vVar; varying float vHF;
const vec2 PD[12] = vec2[12](
  vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457), vec2(-0.203, 0.621),
  vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893),
  vec2(0.507, 0.064), vec2(0.896, 0.412), vec2(-0.322, -0.933), vec2(-0.792, -0.598));
// 8 evenly spread taps (subset of the old 12): shadow edges at 2048/4096 texels read the same after the soft filter
const vec2 P8[8] = vec2[8](
  vec2(-0.326, -0.406), vec2(-0.696, 0.457), vec2(0.962, -0.195), vec2(0.519, 0.767),
  vec2(0.185, -0.893), vec2(0.507, 0.064), vec2(-0.322, -0.933), vec2(-0.840, -0.074));
float hash12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float shadowAt(vec3 wp){
  if (uShadowOn < 0.5) return -1.0;
  vec4 sp = uShadowMat * vec4(wp, 1.0);
  vec3 s = sp.xyz / sp.w * 0.5 + 0.5;
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return -1.0;
  float edge = smoothstep(0.0, 0.08, min(min(s.x, s.y), min(1.0 - s.x, 1.0 - s.y)));
  // stable interleaved-gradient rotation shared by the blocker search and the filter (see below)
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float rot = ign * 6.2831853;
  float ca = cos(rot), sa = sin(rot);
  mat2 R = mat2(ca, sa, -sa, ca);
  float bias = 0.0008;
  // PCSS blocker search (3 well-spread taps; the penumbra estimate only needs the blocker depth range)
  float bsum = 0.0, bn = 0.0;
  for (int i = 0; i < 3; i++) {
    float d = texture2D(uShadow, s.xy + R * P8[i * 3] * (uShadowTexel * 5.0)).r;
    if (d < s.z - bias) { bsum += d; bn += 1.0; }
  }
  if (bn < 0.5) return mix(-1.0, 1.0, edge);
  float pen = clamp((s.z - bsum / bn) * uShadowSoft, 1.0, 7.0) * uShadowTexel;
  // full shadow core (every blocker tap hit, tight penumbra): the filter would return ~0 anyway
  if (bn > 2.5 && pen <= uShadowTexel * 1.5) return mix(-1.0, 0.0, edge);
  // distance LOD: past 48 blocks a pixel spans several shadow texels, 8 taps look the same as 12
  bool farS = vDepth > 48.0;
  float nT = farS ? 8.0 : 12.0;
  // Shadow-edge diffusion: an interleaved-gradient rotation spreads a 12-tap Vogel disk over the penumbra, and every
  // tap contributes a smoothstep band instead of a binary hit. The old 6-tap hash scatter resolved as hundreds of
  // single-pixel lit/shadow dots along soft edges; this gives the penumbra a continuous gradient at the same texel cost.
  // tap contributions use smoothstep instead of a binary hit; the shared IGN rotation above spreads them
  float soft = max(uShadowTexel * 0.85, pen * 0.22);
  float sum = 0.0, wsum = 0.0;
  for (int i = 0; i < 12; i++) {
    if (farS && i >= 8) break;
    float fi = float(i);
    float rr = sqrt((fi + 0.5) / nT);
    float aa = fi * 2.39996323 + rot;                 // Vogel spiral
    vec2 off = vec2(cos(aa), sin(aa)) * rr;
    float d = texture2D(uShadow, s.xy + off * pen).r;
    sum += smoothstep(-soft, soft, d - (s.z - bias));
    wsum += 1.0;
  }
  return mix(-1.0, sum / wsum, edge);
}
vec3 skyCol(vec3 d){ return mix(uSkyHor, uSkyTop, sqrt(max(d.y, 0.0))); }
float texLum(vec2 uv){ return dot(texture2D(map, uv).rgb, vec3(0.299, 0.587, 0.114)); }
// Fresnel / retro-reflection exponents as multiply chains (pow(x,5) is a transcendental on the CPU rasteriser)
float p5(float x){ float x2 = x * x; return x2 * x2 * x; }
float p6(float x){ float x2 = x * x; return x2 * x2 * x2; }
vec3 axisSnap(vec3 a){
  vec3 b = abs(a);
  if (b.x > b.y && b.x > b.z) return vec3(sign(a.x), 0.0, 0.0);
  if (b.y > b.z) return vec3(0.0, sign(a.y), 0.0);
  return vec3(0.0, 0.0, sign(a.z));
}
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 fq = fract(p); fq = fq * fq * (3.0 - 2.0 * fq);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c2 = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, fq.x), mix(c2, d, fq.x), fq.y);
}
// WET: weather-surface code (wetness, puddles, rain rings, splashes, snow cover) is compiled out unless the
// weather currently drives it - a software rasteriser still pays for branches it never takes, so this is ~19 ms.
#if WET
// animated rain-drop rings; returns a horizontal normal gradient
vec2 ripples(vec2 p, float t){
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * 1.7 + float(k) * vec2(0.37, 0.61);
    vec2 id = floor(q); vec2 fr = fract(q);
    float h = hash12(id + float(k) * 7.3);
    vec2 ctr = vec2(0.25) + 0.5 * vec2(h, hash12(id + 3.1));
    float ph = fract(t * 1.3 + h);
    vec2 dv = fr - ctr; float d = length(dv);
    float r = d - ph * 0.45;
    float w = sin(r * 60.0) * (1.0 - smoothstep(0.0, 0.06, abs(r))) * (1.0 - ph);
    g += dv / max(d, 0.001) * w;
  }
  return g;
}
// rain puddles: world-space depth field (>0 = under water). Low spots = noise valleys + corners against walls (low AO);
// as the global level uPuddle rises, small patches grow and merge into larger connected sheets.
float puddleDepth(vec2 xz, float ao){
  float pn = vnoise(xz * 0.09) * 0.5 + vnoise(xz * 0.31 + 3.7) * 0.32 + vnoise(xz * 1.1 + 9.1) * 0.18;
  pn += (1.0 - ao) * 0.22;
  float th = mix(0.80, 0.30, uPuddle);
  return (pn - th) / 0.14;
}
// raindrop impacts on a puddle: short-lived bright splash crowns on random cells
float rainSplash(vec2 xz, float t){
  vec2 q = xz * 2.3; vec2 id = floor(q); vec2 fr = fract(q);
  float h = hash12(id); float ph = fract(t * 1.7 + h * 7.0);
  vec2 ctr = vec2(0.2) + 0.6 * vec2(hash12(id + 5.3), hash12(id + 9.1));
  float d = length(fr - ctr);
  return step(0.55, h) * (1.0 - smoothstep(0.0, 0.08 + ph * 0.1, d)) * (1.0 - smoothstep(0.0, 0.25, ph));
}
#endif
float caustic(vec2 p, float t){
  float v = sin(p.x * 2.1 + t * 1.3 + sin(p.y * 1.7 + t))
          + sin(p.y * 2.3 - t * 1.1 + sin(p.x * 1.9 - t * 0.8))
          + sin((p.x + p.y) * 1.6 + t * 0.9 + sin(p.x * 0.7 - p.y * 1.3 + t * 0.5));
  return exp(-abs(v) * 3.0);
}
// two-octave, slightly chromatic caustics (light focused by the moving surface)
vec3 causticC(vec2 p, float t){
  float b = caustic(p * 1.73 + vec2(2.3, 1.1), t * 1.37);
  vec3 c = vec3(caustic(p + vec2(0.045, 0.02), t), caustic(p, t), caustic(p - vec2(0.045, 0.02), t));
  return c * 0.8 + vec3(b) * 0.45;
}
vec3 toLin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
#if MIRRORS
// mirror block: planar reflection of the plane this fragment lies on (a = 1), or a = 0 when no texture is bound for it
vec4 mirrorRefl(vec3 wp, vec3 nn){
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uMirN) break;
    vec4 pl = uMirPlane[i];
    if (dot(nn, pl.xyz) > 0.9 && abs(dot(pl.xyz, wp) + pl.w) < 0.02) {
      vec4 cc = uMirMat[i] * vec4(wp, 1.0);
      vec2 uv = clamp(cc.xy / cc.w, 0.0005, 0.9995);
      vec3 r = i == 0 ? texture2D(uMirTex0, uv).rgb : i == 1 ? texture2D(uMirTex1, uv).rgb : i == 2 ? texture2D(uMirTex2, uv).rgb : texture2D(uMirTex3, uv).rgb;
      return vec4(r, 1.0);
    }
  }
  return vec4(0.0);
}
// 1 on the mirror's 1-texel iron frame; vVar.x is a mask of the face edges that border a non-mirror (framed) neighbour
float mirrorFrame(){
  vec2 lu = fract(vUv * ATLAS_N);
  float m = floor(vVar.x + 0.5), fw = 1.0 / 16.0, fr = 0.0;
  if (mod(m, 2.0) > 0.5 && lu.x < fw) fr = 1.0;
  if (mod(floor(m / 2.0), 2.0) > 0.5 && lu.x > 1.0 - fw) fr = 1.0;
  if (mod(floor(m / 4.0), 2.0) > 0.5 && lu.y < fw) fr = 1.0;
  if (mod(floor(m / 8.0), 2.0) > 0.5 && lu.y > 1.0 - fw) fr = 1.0;
  return fr;
}
#endif
// wrap a uv inside its own 16px atlas tile (half-texel margin so nearest sampling never bleeds)
vec2 inTile(vec2 uv, vec2 tile0){ return tile0 + clamp(fract((uv - tile0) * ATLAS_N), 0.5 / 16.0, 15.5 / 16.0) / ATLAS_N; }
// POM height: bright pixels stand proud, dark cracks/mortar sink
float pomH(vec2 uv){ return clamp((texLum(uv) - 0.18) * 1.7, 0.0, 1.0); }
// biome / landscape tint for grass & foliage (vVar: x = patch variation -1..1, y = warmth -1..1, z = 1 tintable)
vec3 foliageTint(vec3 c){
  if (vVar.z < 0.5 || vVar.z > 1.5) return c;
  vec3 t = mix(vec3(0.92, 1.02, 1.06), vec3(1.07, 1.0, 0.86), vVar.x * 0.5 + 0.5);
  t *= mix(vec3(1.0), vec3(1.16, 1.02, 0.66), max(vVar.y, 0.0) * 0.55);  // dry, olive-gold near deserts
  t *= mix(vec3(1.0), vec3(0.86, 0.96, 1.06), max(-vVar.y, 0.0) * 0.5); // cold, bluish-dark in snowy lands
  return c * t;
}
// GGX sun specular (returns radiance multiplier, includes N.L)
float ggxSpec(vec3 n, vec3 v, vec3 l, float rough, float f0){
  vec3 h = normalize(v + l);
  float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.001), nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0);
  float a = rough * rough, a2 = a * a;
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * dd * dd);
  float k = a * 0.5;
  float vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  float F = f0 + (1.0 - f0) * p5(1.0 - vh);
  return D * vis * F * nl;
}
// held dynamic light (torch / glowstone / lava bucket in hand): smooth falloff, 0 when off
// fire flicker: nearby surfaces dim/brighten together (low spatial frequency), with fast gusty dips like a real flame
float fireFlick(vec3 p){
  vec2 q = p.xz * 0.22 + vec2(p.y * 0.17, -p.y * 0.13);
  float a = vnoise(q + vec2(uTime * 2.3, uTime * 1.7));
  float b = vnoise(q * 1.7 - vec2(uTime * 6.1, -uTime * 4.9));
  float c = vnoise(q * 0.6 + vec2(uTime * 11.0, uTime * 9.0));
  float g = a * 0.5 + b * 0.32 + c * 0.18;
  return 0.74 + 0.36 * smoothstep(0.15, 0.85, g);
}
float playerLightAt(vec3 wp){
  if (uPlayerLight.w <= 0.0) return 0.0;
  float d = length(wp - uPlayerLight.xyz);
  float a = clamp(1.0 - d / 13.0, 0.0, 1.0);
  return uPlayerLight.w * a * a;
}
// slow undulation for lava / portals: same shape as fireFlick but a fraction of the speed
float lavaFlick(vec3 p){
  vec2 q = p.xz * 0.13 + vec2(p.y * 0.09, -p.y * 0.07);
  float a = vnoise(q + vec2(uTime * 0.42, uTime * 0.31));
  float b = vnoise(q * 1.6 - vec2(uTime * 0.83, -uTime * 0.67));
  return 0.86 + 0.18 * (a * 0.7 + b * 0.3);
}
// Per-block point lights: up to 12 nearest sources, each with its own colour, range and flicker. The baked block-light
// level (blk) acts as a cheap visibility mask, so a torch does not shine through a wall; the normal term gives the
// directional shading a real light has, and the normal-independent part is a lightweight one-bounce fill.
vec3 pointLightsAt(vec3 wp, vec3 n, float ao, float mask){
  if (uLightN < 0.5 || mask <= 0.001) return vec3(0.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uLightN) break;
    vec3 Lv = uLightPos[i] - wp;
    float d2 = dot(Lv, Lv);
    float r = uLightMeta[i].y;
    if (d2 > r * r) continue;
    float d = sqrt(d2);
    float att = 1.0 - d / r;
    att = att * att / (1.0 + d2 * 0.04);
    float nl = max(dot(n, Lv / max(d, 1e-4)), 0.0);
    float fa = uLightMeta[i].x;
    float fk = 1.0;
    if (fa > 0.001) {
      float sp = uLightMeta[i].w, ph = uLightMeta[i].z;
      float q1 = vnoise(vec2(ph + uTime * sp, ph * 0.7 - uTime * sp * 1.7));
      float q2 = vnoise(vec2(ph * 2.3 - uTime * sp * 2.3, ph * 1.9 + uTime * sp * 2.9));
      fk = 1.0 - fa * (0.55 - 0.55 * (q1 * 0.7 + q2 * 0.3)) * uFlicker;
    }
    acc += uLightCol[i] * fk * att * (nl * 0.85 + 0.15 + 0.16 * uBounce);
  }
  return acc * mask * mix(0.55, 1.0, ao);
}
vec3 applyFog(vec3 col, vec3 v, float f){
  // aerial perspective: distant terrain desaturates and shifts toward the horizon sky
  float ap = smoothstep(uFogNear * 0.3, uFogFar, vDepth);
  if (ap > 0.0) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 hor = uSkyHorL;
    col = mix(col, mix(vec3(lum), col, 0.55) * vec3(0.86, 0.94, 1.08) + hor * 0.18, ap * 0.55);
    // horizon silhouette haze: tall far-off hills fade into a soft sky-coloured veil
    float hz = ap * smoothstep(uSeaLevel + 6.0, uSeaLevel + 45.0, vWorld.y) * 0.35;
    col = mix(col, hor * 0.9, hz);
  }
  // height fog arrives from the vertex stage (vHF)
  float hf = vHF;
  float ft = max(f, hf);
  float sunAmt = p6(max(dot(-v, uSunDir), 0.0)) * clamp(uSunDir.y * 4.0 + 0.3, 0.0, 1.0);
  vec3 fogC = uFogColorL;
  if (uMode > 0.5) { float fl = dot(fogC, vec3(0.2126, 0.7152, 0.0722)); fogC = max(mix(vec3(fl), fogC, 1.3), 0.0) * vec3(0.92, 0.97, 1.05); } // match the richer HDR sky dome
  fogC += uSunCol * sunAmt * 0.45;
  return mix(col, fogC, ft);
}
void main(){
  vec4 c = texture2D(map, vUv);
  if (c.a < uAlphaTest) discard;
#ifdef PREPASS
  gl_FragColor = vec4(0.0); return;   // depth pre-pass: same coverage (alpha test, greedy UVs) and depth, no shading
#endif
  float f = smoothstep(uFogNear, uFogFar, vDepth);
  float blk = min(vL.z, 1.0);
  float emFlick = clamp(vL.z - 2.0, 0.0, 1.0);   // emissive pitch 2 + per-block flicker amount
  float wMurk = 0.0; bool wCol = false; vec3 wRGB = vec3(0.0); float lx = vL.x, wS = 0.0;
#ifdef WATER_MAT
  // water colour (meshcore.js): aVar = 2 + rgb averaged per vertex, aLight.x = faceShade + 4 * murk.
  if (uWater > 0.5 && vVar.x > 1.5) {
    vec3 dWx = dFdx(vWorld), dWy = dFdy(vWorld), fnW = normalize(cross(dWx, dWy));
    float fsW = abs(fnW.y) > 0.5 ? 1.0 : (abs(fnW.x) > 0.5 ? 0.8 : 0.65);
    lx = fsW; wRGB = clamp(vVar - 2.0, 0.0, 1.0); wMurk = clamp((vL.x - fsW) * 0.25, 0.0, 1.0);
    // plumes: where the colour varies across the face, look it up at a point displaced by flowing domain-warped noise
    // (first-order, from the screen-space gradient) so boundaries curl into wisps and clouds instead of straight ramps
    vec3 gR = dFdx(wRGB), gR2 = dFdy(wRGB); float gM = dFdx(wMurk), gM2 = dFdy(wMurk);
    if (dot(gR, gR) + dot(gR2, gR2) + gM * gM + gM2 * gM2 > 1e-9 && vDepth < 120.0) {
      vec2 pw = vWorld.xy, a1 = dWx.xy, a2 = dWy.xy;
      if (abs(fnW.y) > 0.5) { pw = vWorld.xz; a1 = dWx.xz; a2 = dWy.xz; }
      else if (abs(fnW.x) > 0.5) { pw = vWorld.zy; a1 = dWx.zy; a2 = dWy.zy; }
      float det = a1.x * a2.y - a2.x * a1.y;
      if (abs(det) > 1e-7) {
        float tt = uTime;
        vec2 q = pw * 0.55 + vec2(tt * 0.031, -tt * 0.023);
        vec2 w1 = vec2(vnoise(q), vnoise(q + vec2(5.2, 1.3)));
        vec2 q2 = pw * 1.3 + w1 * 2.2 + vec2(-tt * 0.05, tt * 0.04);
        vec2 o = (vec2(vnoise(q2), vnoise(q2 + vec2(3.7, 8.1))) - 0.5) * 1.1 + (w1 - 0.5) * 0.4;
        vec2 so = vec2(a2.y * o.x - a2.x * o.y, -a1.y * o.x + a1.x * o.y) / det;   // world offset -> screen offset
        float sl = length(so); if (sl > 60.0) so *= 60.0 / sl;
        wRGB = clamp(wRGB + gR * so.x + gR2 * so.y, 0.0, 1.0);
        wMurk = clamp(wMurk + gM * so.x + gM2 * so.y, 0.0, 1.0);
      }
    }
    // colour strength vs. clean water: clean water keeps its original look (and no swamp tint)
    // clean water is "no pigment": a blend toward clean = the pigment's colour at a lower concentration wS (not a grey-blue
    // average), so muddy fades to a tan haze and dye to a pale ink instead of a dark blue seam
    vec3 dC = wRGB - vec3(0.20, 0.42, 0.80);
    wS = clamp(max(length(dC) * 1.45, wMurk * 1.15), 0.0, 1.0);
    wRGB = clamp(vec3(0.20, 0.42, 0.80) + dC / max(wS, 0.05), 0.0, 1.0);
    wMurk = clamp(wMurk / max(wS, 0.05), 0.0, 1.0);   // murk of the pigment itself (shading scales it by wS)
    wCol = wS > 0.002;
    if (wCol) {
      float lum = dot(wRGB, vec3(0.299, 0.587, 0.114));
      vec2 sp = vWorld.xz + vWorld.y * 0.37;
      // suspended silt: slow drifting grain in murky water; dyes get faint ink streaks
      float silt = vnoise(sp * 3.1 + vec2(uTime * 0.07, uTime * 0.05)) * 0.6 + vnoise(sp * 9.0 - vec2(uTime * 0.11, 0.0)) * 0.4;
      float ink = vnoise(vec2(sp.x * 0.8 + sp.y * 0.6, sp.y * 2.2 - sp.x * 0.4) + uTime * 0.02);
      vec3 wc2 = wRGB * (0.55 + 0.9 * lum) * (1.0 + wMurk * (silt - 0.5) * 0.35 + (1.0 - wMurk) * (ink - 0.5) * 0.18);
      wMurk = clamp(wMurk * (0.88 + 0.24 * silt), 0.0, 1.0);
      wS = clamp(wS * mix(1.0, 0.45 + 1.1 * ink * silt * 1.6, 4.0 * wS * (1.0 - wS)), 0.0, 1.0);   // wisps where it's partly mixed
      c.rgb = mix(c.rgb, wc2, wS);
    }
  }
#endif
#if SP == 0
  {
#if MIRRORS
    if (vMat > 7.5 && vMat < 8.5 && mirrorFrame() < 0.5) {   // fast mode mirror: low-res reflection, or a dim sky sheen
      vec3 fnm = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(fnm, cameraPosition - vWorld) < 0.0) fnm = -fnm;
      vec4 mr = mirrorRefl(vWorld, fnm);
      vec3 mc = mr.a > 0.5 ? mr.rgb * vec3(0.9, 0.92, 0.95) : mix(uSkyHor, uSkyTop, 0.5 + 0.4 * fnm.y) * (0.3 + 0.55 * vL.y * uDay) + vec3(0.04);
      gl_FragColor = vec4(mr.a > 0.5 ? mc : mix(mc, uFogColor, f), 1.0);
      return;
    }
#endif
    // fireFlick is 3 value-noise lookups: only pay for it where a torch / held light actually reaches
    vec3 lit = max(vec3(vL.y * uDay), blk > 0.0 ? pow(blk, 0.85) * vec3(1.0, 0.86, 0.62) : vec3(0.0));
    lit = max(lit, vec3(uMinLight));
    lit = max(lit, uDimAmb);   // nether / end ambient glow (black in the overworld)
    float plF = playerLightAt(vWorld);
    if (plF > 0.0) lit = max(lit, plF * mix(1.0, fireFlick(uPlayerLight.xyz), uFlicker) * vec3(1.0, 0.86, 0.62));
    vec3 fcol = foliageTint(c.rgb) * lit * lx;
#if WET
    if (uPuddle > 0.005 && vMat < 0.5 && vL.y > 0.8 && vDepth < 64.0) {   // fast mode: darker wet sheen where puddles sit
      vec3 fn = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      if (abs(fn.y) > 0.9) {
        float pm = smoothstep(0.0, 0.4, puddleDepth(vWorld.xz, 1.0)) * smoothstep(0.8, 1.0, vL.y);
        vec3 vv = normalize(cameraPosition - vWorld);
        float fr = 0.04 + 0.96 * p5(1.0 - abs(vv.y));
        fcol = mix(fcol, fcol * 0.55 + mix(uSkyHor, uSkyTop, 0.5) * lit * (0.15 + 0.6 * fr), pm);
      }
    }
#endif
    gl_FragColor = vec4(mix(fcol, uFogColor, f), wCol ? mix(c.a * uAlpha, 0.97, wMurk * wS) : c.a * uAlpha);
    return;
  }
#else
  // distant pixel-art anti-shimmer: two opposite diagonal taps give the same box-filter look as four
  vec2 duvx = dFdx(vUv), duvy = dFdy(vUv);
  float fp = max(length(duvx), length(duvy)) * ATLAS_PX;
  if (fp > 1.2 && uWater < 0.5) {
    vec2 t0 = floor(vUv * ATLAS_N) / ATLAS_N;
    vec3 acc = texture2D(map, inTile(vUv + duvx * 0.3 + duvy * 0.1, t0)).rgb
             + texture2D(map, inTile(vUv - duvx * 0.3 - duvy * 0.1, t0)).rgb;
    c.rgb = mix(c.rgb, acc * 0.5, smoothstep(1.2, 2.5, fp) * 0.8);
  }
  c.rgb = foliageTint(c.rgb);
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 toCam = cameraPosition - vWorld;
  if (dot(n, toCam) < 0.0) n = -n;
  vec3 v = normalize(toCam);
#if MIRRORS
  if (vMat > 7.5 && vMat < 8.5 && mirrorFrame() < 0.5) {
    // perfect mirror: the planar reflection already carries lighting, shadows and fog along the full (camera -> mirror -> object) path
    vec4 mr = mirrorRefl(vWorld, n);
    vec3 mc;
    if (mr.a > 0.5) mc = toLin(mr.rgb) * vec3(0.9, 0.92, 0.95);
    else { vec3 rd = reflect(-v, n); mc = toLin(skyCol(rd)) * (0.15 + 0.55 * vL.y) * 0.85 + uDimAmbL * 0.3; mc = applyFog(mc, v, f); }
    gl_FragColor = vec4(pow(max(mc, 0.0), vec3(1.0 / 2.2)), 1.0);
    return;
  }
#endif
  float sky = vL.y;
  bool plant = vMat > 1.5 && vMat < 3.5;
  bool leaves = vMat > 0.5 && vMat < 1.5;
  bool foliage = plant || leaves;
  float sh = shadowAt(vWorld + n * (foliage ? 0.12 : 0.06));
  if (sh < 0.0) sh = step(0.9, sky);           // outside the shadow map: fall back to sky exposure
  vec3 albedo = toLin(c.rgb);
  bool emissive = vL.z > 1.5;
  // recover pure AO from faceShade*AO (face shade is replaced by real lighting)
  float fs = n.y > 0.5 ? 1.0 : (n.y < -0.5 ? 0.5 : (abs(n.x) > 0.5 ? 0.8 : 0.65));
  float ao = plant || emissive ? 1.0 : clamp(lx / fs, 0.0, 1.0);
  ao = ao * ao * (3.0 - 2.0 * ao) * 0.85 + 0.15;
  float plA = playerLightAt(vWorld);
  // fire flicker is per-source now: the baked light level is steady, held lights flicker, and each point light carries
  // its own flicker amount (0 for glowstone / sea lantern / amethyst, >0 only for torches, fire, lava, portals)
  float heldFlick = plA > 0.0 ? mix(1.0, fireFlick(uPlayerLight.xyz), uFlicker) : 1.0;
  // block light: level -> brightness with Minecraft's smooth curve (l / (4 - 3l)) instead of a cubic hotspot, softened in
  // corners by AO, plus a dim wide bounce fill (sqrt falloff) tinted by the lit surface so torch-lit caves fade out gently
  float blC = blk / (4.0 - 3.0 * blk);
  vec3 bTint = mix(vec3(1.0), albedo / max(max(albedo.r, albedo.g), max(albedo.b, 0.05)), 0.35);
  vec3 bakeCol = mix(vec3(1.0), uTorchCol, 0.55);   // neutral-ish fill, colour comes from the point lights
  float pointK = uPointOn > 0.5 ? 0.35 : 1.0;
  vec3 torch = bakeCol * (blC * 2.6 * pointK * mix(1.0, ao, 0.5) + sqrt(blk) * 0.075 * ao * bTint);
  if (plA > 0.0) {
    vec3 pld = normalize(uPlayerLight.xyz - vWorld + vec3(0.0, 0.001, 0.0));
    float pln = foliage ? 0.8 : max(dot(n, pld), 0.0) * 0.75 + 0.25;
    torch += uTorchCol * 2.6 * heldFlick * plA * pln;
  }
  if (uPointOn > 0.5 && vDepth < 48.0) {
    // the baked level doubles as a cheap wall mask: no point light through solid blocks. Overlapping lights are
    // soft-capped so a torch-lit room gains direction and colour without clipping to white.
    vec3 p = pointLightsAt(vWorld, n, ao, smoothstep(0.0, 0.12, blk));
    torch += p / (1.0 + p * 0.85) * 0.95;
  }
  float sunUp = clamp(uSunDir.y * 3.0 + 0.1, 0.0, 1.0);
  // sky ambient: up-facing sees the whole dome, down-facing sees warm bounced ground
  vec3 skyAmb = uAmbCol * (0.6 + 0.4 * n.y) * sky;
  // golden hour: the whole dome is still bright while direct sun on flat ground collapses - lift & warm the fill so shade isn't mud
  float lowSun = smoothstep(-0.04, 0.1, uSunDir.y) * (1.0 - smoothstep(0.18, 0.5, uSunDir.y));
  skyAmb *= 1.0 + lowSun * vec3(1.1, 0.95, 0.7);
  vec3 bounce = uSunCol * sunUp * 0.10 * (0.55 - 0.45 * n.y) * sky * vec3(1.0, 0.85, 0.65);
  vec3 amb = (skyAmb + bounce) * ao + vec3(0.010, 0.010, 0.016) * ao + uDimAmbL * 0.9 * ao;
  // cave ambient: a cool, very soft fill where no sky light reaches, so deep caves stay readable instead of pure black.
  // It is deliberately unlit-looking (no normal term) and tiny; point lights and their bounce supply the local shape.
  amb += uCaveCol * uCaveFill * (1.0 - clamp(sky, 0.0, 1.0)) * (0.35 + 0.65 * ao);
#ifdef WATER_MAT
  if (uWater > 0.5 && (vMat < 6.5 || vMat > 7.5)) {   // vMat 7 = nether portal sheet: drawn in the translucent layer but not water
    // Shader water uses the smooth palette colour, not the pixel atlas tile: the 16x16 texture is what makes it read as
    // "raster water". Refraction, absorption, waves, foam and reflections still supply all the detail.
    albedo = toLin(wCol ? wRGB : vec3(0.20, 0.42, 0.80));
    vec2 p = vWorld.xz; float t = uTime; float wt = t * 0.38;   // slow swell time
    vec2 g = vec2(0.0);
    g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 1.3 + wt * 1.5) * 0.055;
    g += vec2(-0.5, 0.85) * cos(dot(p, vec2(-0.5, 0.85)) * 2.1 + wt * 2.0) * 0.038;
    g += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 3.7 + wt * 2.9) * 0.022;
    g += vec2(-0.7, -0.7) * cos(dot(p, vec2(-0.7, -0.7)) * 6.3 + wt * 3.8) * 0.012;
    if (uRefrOn > 0.5 && vDepth < 80.0) {
      // fine normal-mapped detail: two scrolling value-noise height layers (finite-difference gradients)
      vec2 q1 = p * 3.1 + vec2(wt * 0.35, wt * 0.21), q2 = p * 5.3 - vec2(wt * 0.27, -wt * 0.4);
      float h1 = vnoise(q1), e = 0.08;
      vec2 dg = vec2(vnoise(q1 + vec2(e, 0.0)) - h1, vnoise(q1 + vec2(0.0, e)) - h1) * (0.008 / e);
      if (vDepth < 40.0) {   // second ripple octave only where it can be seen
        float h2 = vnoise(q2);
        dg += vec2(vnoise(q2 + vec2(e, 0.0)) - h2, vnoise(q2 + vec2(0.0, e)) - h2) * (0.005 / e);
      }
      if (vDepth < 16.0) {   // third, fine capillary octave: breaks up the repeating swell up close
        vec2 q3 = p * 9.4 + vec2(-wt * 0.5, wt * 0.6);
        float h3 = vnoise(q3);
        dg += vec2(vnoise(q3 + vec2(e, 0.0)) - h3, vnoise(q3 + vec2(0.0, e)) - h3) * (0.002 / e);
      }
      g += dg * (1.0 - smoothstep(30.0, 80.0, vDepth));
    }
    g *= uWaterWave;   // Options > Water waves
    // interactive ripples (Options > Realistic water movement): gradient of the CPU wave heightfield
    if (uWSim.w > 0.5 && abs(n.y) > 0.5 && abs(vWorld.y - uWSimY) < 0.6) {
      vec2 su = (p - uWSim.xy) / uWSim.z;
      if (su.x > 0.0 && su.y > 0.0 && su.x < 1.0 && su.y < 1.0) {
        float e = 1.0 / 128.0;
        vec2 hg = vec2(texture2D(tWSim, su + vec2(e, 0.0)).r - texture2D(tWSim, su - vec2(e, 0.0)).r,
                       texture2D(tWSim, su + vec2(0.0, e)).r - texture2D(tWSim, su - vec2(0.0, e)).r);
        float edge = smoothstep(0.0, 0.1, min(min(su.x, su.y), min(1.0 - su.x, 1.0 - su.y)));
        g += hg * 6.0 * edge;
      }
    }
#if WET
    if (uWet > 0.01 && vDepth < 48.0) g += ripples(p, t) * 0.12 * uWet * sky;
#endif
    vec3 wn = normalize(vec3(-g.x, 1.0, -g.y));
#if REFR
    if (uRefrOn > 0.5) {
      // ===== physically-based water: refraction + depth absorption, Fresnel reflection, glints, foam, soft edges, underwater TIR =====
      bool under = n.y < -0.5;                                  // looking at the surface from below
      vec3 wN = abs(n.y) < 0.5 ? n : (under ? normalize(vec3(g.x, -1.0, g.y)) : wn);
      vec2 suv = gl_FragCoord.xy / uViewSize;
      vec4 rs0 = texture2D(tRefr, suv);                         // rgb: opaque scene (encoded), a: its linear view depth
      float rayK = length(toCam) / max(vDepth, 1e-3);
      float thick0 = max(rs0.a - vDepth, 0.0) * rayK;           // water thickness along the view ray
      float sunVis = max(sh, 0.0);
      vec3 hue = albedo / max(max(albedo.r, albedo.g), max(albedo.b, 1e-3));
      vec3 scatter = mix(vec3(0.010, 0.068, 0.085), hue * vec3(0.03, 0.06, 0.07), 0.35) * (amb * 1.4 + uSunCol * sunUp * 0.3 * max(sh, 0.3) + torch * 0.3);
      vec3 SIG = vec3(0.45, 0.12, 0.085);                      // per-block absorption: shallow = clear turquoise, deep = dark blue
      if (wCol) {   // tinted absorption from the water colour; murk = heavy absorption + in-scattering (mud reads opaque brown)
        vec3 wl = toLin(wRGB);
        // hue-based absorption (an ink passes its own hue, so blends stay clear instead of going grey-dark) + murk turbidity
        vec3 hueW = wl / max(max(wl.r, wl.g), max(wl.b, 0.03));
        SIG = mix(SIG, mix(SIG, (1.0 - hueW) * 0.75 + 0.06, 0.85) + wMurk * (0.6 + 2.0 * wMurk), wS);
        scatter = mix(scatter, mix(wl, hueW * 0.22, 0.4) * (amb * 1.4 + uSunCol * sunUp * 0.3 * max(sh, 0.3) + torch * 0.3) * (0.25 + 0.85 * wMurk), wS);
      }
      vec3 col;
      if (!under) {
        // chromatic refraction: the offset grows with water thickness, and red/green/blue sample slightly different
        // positions (a real water surface disperses by wavelength). Three taps replace the old single tap, so the
        // seabed reads glassy and a little softer through deep columns instead of a hard copy of the bottom.
        float reach = 0.085 * min(thick0, 1.8) / (1.0 + vDepth * 0.035);
        vec2 off = wN.xz * reach;
        float disp = 0.028 * min(thick0, 2.0) / (1.0 + vDepth * 0.05) + 0.004;
        vec4 rr = texture2D(tRefr, suv + off * (1.0 + disp));
        vec4 rg = texture2D(tRefr, suv + off);
        vec4 rb = texture2D(tRefr, suv + off * (1.0 - disp));
        if (rr.a < vDepth) rr = rs0;                            // refracted tap landed on something in front of the water
        if (rg.a < vDepth) rg = rs0;
        if (rb.a < vDepth) rb = rs0;
        float th = max(rg.a - vDepth, 0.0) * rayK;
        vec3 Tm = exp(-th * SIG);
        vec3 refrRGB = vec3(toLin(rr.rgb).r, toLin(rg.rgb).g, toLin(rb.rgb).b);
        vec3 refr = refrRGB * Tm + scatter * (1.0 - Tm);
        float nv = max(dot(v, wN), 0.0);
        float fres = 0.02 + 0.98 * p5(1.0 - nv);
        vec3 rd = reflect(-v, wN); rd.y = abs(rd.y);
        vec3 refl = toLin(skyCol(rd)) * (0.25 + 0.75 * sky);
        float lowW = smoothstep(-0.08, 0.04, uSunDir.y) * (1.0 - smoothstep(0.2, 0.5, uSunDir.y)) * smoothstep(0.2, 0.5, uDay);
        if (lowW > 0.0) {
          float az = max(dot(normalize(rd.xz + vec2(1e-4, 0.0)), normalize(uSunDir.xz + vec2(1e-4, 0.0))), 0.0);
          refl = mix(refl, max(refl, uSkyHorL * 1.5) + uSunCol * (0.12 + 0.55 * az * az) * (1.0 - rd.y * 0.7), lowW * (0.25 + 0.75 * sky));
        }
        if (uPlanarOn > 0.5 && abs(vWorld.y - uPlanarY) < 0.15) {
          vec4 pc = uPlanarMat * vec4(vWorld, 1.0);
          refl = toLin(texture2D(tPlanar, clamp(pc.xy / pc.w + wN.xz * 0.10 / (1.0 + vDepth * 0.03), 0.001, 0.999)).rgb);
        }
        // sun glint broken up by drifting capillary noise: highlights sparkle and travel instead of sitting as a
        // single bright blob on the swell
        float glint = vnoise(p * 6.0 + vec2(wt * 0.7, -wt * 0.5)) * vnoise(p * 11.0 - vec2(wt * 0.4, wt * 0.6));
        float sparkle = 0.55 + 0.7 * smoothstep(0.42, 0.78, glint);
        vec3 spec = uSunCol * (ggxSpec(wN, v, uSunDir, 0.06, 0.02) * 1.5 + pow(max(dot(reflect(-uSunDir, wN), v), 0.0), 1200.0) * 16.0 * sparkle) * sunVis;
        col = mix(refr, refl, fres) + spec;
        col += torch * 0.16;                                  // torchlight / point lights scattering in the water
        col += vec3(0.75, 0.82, 1.0) * uFlash * sky * (0.4 + 1.6 * fres);
        // foam: the mesher's shore corners plus depth-based foam where the water thins out against blocks
        // (both foam terms are exactly 0 past 100 blocks, and the depth foam is exactly 0 once the water is >= 0.55 thick:
        //  skip their noise there)
        float foam = 0.0;
        if (vMat > 9.5 && n.y > 0.5 && vDepth < 100.0) {
          float sh0 = clamp(vMat - 10.0, 0.0, 1.0);
          float brk = vnoise(p * 1.7 + vec2(t * 0.3, -t * 0.2));
          float lines = sin(sh0 * 16.0 - t * 2.4 + brk * 5.0) * 0.5 + 0.5;
          foam = sh0 * sh0 * (smoothstep(0.55, 0.9, lines) * 0.6 + smoothstep(0.8, 0.97, sh0) * 0.5) * smoothstep(0.3, 0.6, brk + sh0 * 0.4);
        }
        if (n.y > 0.5 && thick0 < 0.55 && vDepth < 100.0) {
          float fn = vnoise(p * 2.3 + vec2(t * 0.4, -t * 0.3)) + 0.3 * sin(thick0 * 14.0 - t * 2.2);
          foam = max(foam, (1.0 - smoothstep(0.04, 0.55, thick0)) * smoothstep(0.45, 0.85, fn) * 0.85);
        }
        foam = clamp(foam * uFoam, 0.0, 1.0) * (1.0 - smoothstep(50.0, 100.0, vDepth));
        col = mix(col, mix(vec3(0.9, 0.95, 1.0), toLin(wRGB) * 1.6 + 0.25, wMurk * wS * 0.7) * (amb + uSunCol * max(dot(n, uSunDir), 0.0) * sunVis + torch), foam);
        col = mix(toLin(rs0.rgb), col, smoothstep(0.0, 0.07, thick0));   // soft edge where the water meets blocks
      } else {
        // underwater: Snell's window (refracted sky/world above) inside the critical angle, total internal reflection outside
        vec3 I = -v;
        vec3 Tr = refract(I, wN, 1.333);
        vec3 reflC = scatter;
        {
          vec3 P = (viewMatrix * vec4(vWorld, 1.0)).xyz, R = normalize((viewMatrix * vec4(reflect(I, wN), 0.0)).xyz), Q = P;
          float stp = 0.3 + vDepth * 0.02;
          for (int i = 0; i < 14; i++) {
            Q += R * stp; stp *= 1.22;
            if (Q.z > -0.05) break;
            vec4 c4 = uProjM * vec4(Q, 1.0); vec2 uv = c4.xy / c4.w * 0.5 + 0.5;
            if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
            float dz = -Q.z - texture2D(tRefr, uv).a;
            if (dz > 0.0 && dz < stp * 2.5 + 0.3) { vec3 Tt = exp(-length(Q - P) * SIG); reflC = toLin(texture2D(tRefr, uv).rgb) * Tt + scatter * (1.0 - Tt); break; }
          }
        }
        if (dot(Tr, Tr) < 1e-4) col = reflC;
        else {
          float cosT = max(-dot(Tr, wN), 0.0);
          float Rf = 0.02 + 0.98 * p5(1.0 - cosT);
          vec4 c4 = uProjM * viewMatrix * vec4(vWorld + Tr * 24.0, 1.0); vec2 tuv = c4.xy / c4.w * 0.5 + 0.5;
          vec3 trans = (c4.w > 0.0 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) ? toLin(texture2D(tRefr, tuv).rgb) : toLin(skyCol(Tr)) * (0.3 + 0.7 * sky);
          trans += uSunCol * pow(max(dot(Tr, uSunDir), 0.0), 500.0) * 25.0 * sunVis;
          col = mix(trans, reflC, Rf) + scatter * smoothstep(0.75, 1.0, 1.0 - cosT) * 2.0;   // bright rim of the window
        }
      }
      col = applyFog(col, v, f);
      gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 0.5);   // alpha 0.5 marks water for SSR (this pass draws without blending)
      return;
    }
#endif
    if (n.y < 0.5) wn = n;
    float nv = max(dot(v, wn), 0.0);
    float fres = 0.02 + 0.98 * p5(1.0 - nv);
    vec3 rd = reflect(-v, wn); rd.y = abs(rd.y);
    vec3 refl = toLin(skyCol(rd)) * (0.25 + 0.75 * sky);
    // low sun: the HDR dome glows far brighter than the LDR horizon uniform - mirror the sunset horizon and the warm sun-side sky
    float lowW = smoothstep(-0.08, 0.04, uSunDir.y) * (1.0 - smoothstep(0.2, 0.5, uSunDir.y)) * smoothstep(0.2, 0.5, uDay);
    vec3 horW = uSkyHorL;
    if (lowW > 0.0) {
      float az = max(dot(normalize(rd.xz + vec2(1e-4, 0.0)), normalize(uSunDir.xz)), 0.0);
      vec3 glowW = uSunCol * (0.12 + 0.55 * az * az) * (1.0 - rd.y * 0.7);
      refl = mix(refl, max(refl, horW * 1.5) + glowW, lowW * (0.25 + 0.75 * sky));
    }
    float sunVis = max(sh, 0.0);
    vec3 spec = uSunCol * (ggxSpec(wn, v, uSunDir, 0.08, 0.02) * 1.5 + pow(max(dot(reflect(-uSunDir, wn), v), 0.0), 900.0) * 30.0) * sunVis;
    // fake depth absorption: grazing views see "deeper" water, darker and bluer
    float depthF = 1.0 - nv;
    vec3 deep = albedo * vec3(0.35, 0.55, 0.75);
    vec3 bodyTint = mix(albedo, deep, depthF);
    vec3 body = bodyTint * (amb + uSunCol * max(dot(n, uSunDir), 0.0) * sh * 0.5 + torch) * 0.7;
    body += albedo * horW * 0.5 * lowW * sky;   // in-scattered horizon light keeps dusk water from going navy
    vec3 col = mix(body, refl, fres) + spec;
    col += torch * 0.16;
    col += vec3(0.75, 0.82, 1.0) * uFlash * sky * (0.4 + 1.6 * fres);
    // shoreline foam (vMat = 10 + shore proximity on water tops)
    float foam = 0.0;
    if (vMat > 9.5 && n.y > 0.5) {
      float sh0 = clamp(vMat - 10.0, 0.0, 1.0);
      float brk = vnoise(p * 1.7 + vec2(t * 0.3, -t * 0.2));
      float lines = sin(sh0 * 16.0 - t * 2.4 + brk * 5.0) * 0.5 + 0.5;
      foam = sh0 * sh0 * (smoothstep(0.55, 0.9, lines) * 0.7 + smoothstep(0.8, 0.97, sh0) * 0.6) * smoothstep(0.3, 0.6, brk + sh0 * 0.4);
      foam = clamp(foam * uFoam, 0.0, 1.0) * (1.0 - smoothstep(60.0, 110.0, vDepth));
      vec3 foamLit = mix(vec3(0.9, 0.95, 1.0), toLin(wRGB) * 1.6 + 0.25, wMurk * wS * 0.7) * (amb + uSunCol * max(dot(n, uSunDir), 0.0) * max(sh, 0.0) + torch);
      col = mix(col, foamLit, foam);
    }
    col = applyFog(col, v, f);
    gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), clamp(max(mix(mix(0.6, 0.97, wMurk * wS), 0.97, max(fres, depthF * 0.5)), foam * 0.95), 0.0, 1.0) * uAlpha / 0.78);
    return;
  }
#endif
  vec3 col;
  float luma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float near = 1.0 - smoothstep(12.0, 28.0, vDepth);   // fine relief/specular detail is invisible past a few chunks
  float expo = smoothstep(0.8, 1.0, sky);
  float puddleOut = 0.0;
  if (emissive) {
    // glowing pixels (lava hot spots, glowstone crystals, torch flame) burn hotter than dark ones.
    // Only fire-like emitters flicker: the per-block amount is carried in aLight.z (2 + flicker), so glowstone,
    // sea lanterns, amethyst and end rods hold steady.
    float ef = 1.0;
    if (emFlick > 0.001) {
      float baseFlick = (vMat > 5.5 && vMat < 6.5) ? lavaFlick(vWorld) : fireFlick(vWorld);
      ef = mix(1.0, baseFlick, emFlick * uFlicker);
    }
    float hot = smoothstep(0.45, 0.9, luma);
    col = albedo * (1.6 + (3.5 * hot + 6.0 * hot * hot * hot) * uGlow) * (0.72 + 0.3 * ef) + albedo * amb;
    if (vMat > 5.5 && vMat < 6.5) {
      // lava: slow flowing glow, pulsing heat, dark cooling crust with glowing cracks
      vec2 lp = vWorld.xz + vec2(vWorld.y * 0.7, vWorld.y * 0.3);
      float fl = vnoise(lp * 0.55 + vec2(uTime * 0.12, uTime * 0.07));
      float fl2 = vnoise(lp * 1.4 - vec2(uTime * 0.05, -uTime * 0.09) + fl * 2.0);
      float pulse = 0.82 + 0.18 * sin(uTime * 1.4 + fl * 6.2831);
      float crust = smoothstep(0.52, 0.68, fl2 * 0.7 + fl * 0.3);
      float crack = 1.0 - smoothstep(0.0, 0.06, abs(fl2 - 0.5));
      vec3 hotC = vec3(4.2, 1.35, 0.25) * (0.7 + 0.8 * fl) * pulse;
      vec3 crustC = vec3(0.05, 0.018, 0.01) + albedo * 0.15 + albedo * amb;
      vec3 lv = mix(col * 0.5 + hotC, crustC, crust * (1.0 - crack));
      col = lv + vec3(5.0, 1.6, 0.3) * crack * crust * pulse;
    }
  } else {
    vec3 l = uSunDir;
    // ---- crisp pixel parallax occlusion (stone, bricks, planks, logs, ores, gravel...) with sun self-shadowing
    vec2 puv = vUv;
    float pomSh = 1.0;
    float pomFade = 1.0 - smoothstep(9.0, 15.0, vDepth);
#if !FAR
    if (vVar.z > 1.5 && pomFade > 0.001) {
      vec2 ptile = floor(vUv * ATLAS_N) / ATLAS_N;
      vec3 pdp1 = dFdx(vWorld); vec3 pdp2 = dFdy(vWorld);
      vec3 png = normalize(cross(pdp1, pdp2));
      vec3 pq2 = cross(pdp2, png); vec3 pq1 = cross(png, pdp1);
      vec3 pT = axisSnap(pq2 * duvx.x + pq1 * duvy.x);
      vec3 pB = axisSnap(pq2 * duvx.y + pq1 * duvy.y);
      vec3 vt = vec3(dot(v, pT), dot(v, pB), dot(v, n));
      // depth 0.07 block; 1 block = 1 tile = 1/ATLAS_N of the atlas
      // 5 layers + 4 self-shadow taps: the relief is only a few texels deep, finer steps were not visible at pixel-art scale
      vec2 stepUV = -vt.xy / max(vt.z, 0.3) * (0.07 * pomFade / ATLAS_N) / 5.0;
      float layer = 0.0;
      float hh = 1.0 - pomH(inTile(puv, ptile));
      for (int i = 0; i < 5; i++) {
        if (layer >= hh) break;
        puv += stepUV; layer += 0.2;
        hh = 1.0 - pomH(inTile(puv, ptile));
      }
      puv = inTile(puv, ptile);
      vec3 lt = vec3(dot(l, pT), dot(l, pB), dot(l, n));
      if (lt.z > 0.05 && vDepth < 12.0) {
        vec2 sUV = lt.xy / max(lt.z, 0.3) * (0.07 * pomFade / ATLAS_N) / 5.0;
        float sl = hh, occ = 0.0;
        vec2 suv = puv;
        for (int j = 0; j < 4; j++) {
          suv += sUV; sl -= 1.0 / 5.0;
          occ = max(occ, (sl - (1.0 - pomH(inTile(suv, ptile)))) * 5.0);
        }
        pomSh = 1.0 - clamp(occ, 0.0, 1.0) * 0.7 * pomFade;
      }
      c = texture2D(map, puv);
      albedo = toLin(c.rgb);
      luma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    }
#endif
    // ---- procedural pixel-crisp normal map from albedo luminance (same tile only)
    vec3 nb = n;
    float cav = 1.0;
#if !FAR
    if (!plant && near > 0.001) {
      vec2 tile0 = floor(vUv * ATLAS_N) / ATLAS_N;
      vec2 lo = tile0 + vec2(0.5 / ATLAS_PX);
      vec2 hi = tile0 + vec2(15.5 / ATLAS_PX);
      vec2 tc = clamp((floor(puv * ATLAS_PX) + 0.5) / ATLAS_PX, lo, hi);
      float e = 1.0 / ATLAS_PX;
      float hc = luma;   // centre tap already fetched for the albedo
      float hl = texLum(clamp(tc - vec2(e, 0.0), lo, hi));
      float hr = texLum(clamp(tc + vec2(e, 0.0), lo, hi));
      float hd = texLum(clamp(tc - vec2(0.0, e), lo, hi));
      float hu = texLum(clamp(tc + vec2(0.0, e), lo, hi));
      vec3 dp1 = dFdx(vWorld); vec3 dp2 = dFdy(vWorld);
      vec2 du1 = dFdx(vUv); vec2 du2 = dFdy(vUv);
      vec3 ng = normalize(cross(dp1, dp2));
      vec3 q2 = cross(dp2, ng); vec3 q1 = cross(ng, dp1);
      vec3 T = axisSnap(q2 * du1.x + q1 * du2.x);
      vec3 Bt = axisSnap(q2 * du1.y + q1 * du2.y);
      float bs = (vMat > 4.5 ? 0.15 : (leaves ? 0.5 : 1.0)) * near * 1.1;
      nb = normalize(n - (T * (hr - hl) + Bt * (hu - hd)) * bs);
      cav = 1.0 - clamp((0.25 * (hl + hr + hu + hd) - hc) * 1.5, 0.0, 0.35) * near;
    }
#endif
    // ---- material: roughness / F0 / metalness from material id and texel colour
    float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
    float rough = 0.9, f0 = 0.03, metal = 0.0;
    if (vMat > 4.5) { rough = 0.07; f0 = 0.05; }
    else if (vMat > 3.5) {
      float m = smoothstep(0.10, 0.25, sat);
      float bm = smoothstep(0.45, 0.75, luma);
      rough = mix(mix(0.75, 0.45, bm), 0.22, m); f0 = mix(mix(0.03, 0.08, bm), 0.6, m); metal = m;
    }
    else if (leaves) { rough = 0.55; }
    else rough = mix(0.95, 0.7, smoothstep(0.3, 0.8, luma));
    // ---- rain wetness + puddles / snow cover (compiled out unless the weather drives them: WET)
    float wet = 0.0, puddle = 0.0, snowAmt = 0.0;
#if WET
    float up = smoothstep(0.6, 0.95, n.y);
    float porous = vMat > 4.5 ? 0.0 : 1.0;
    wet = plant ? 0.0 : uWet * expo * mix(0.6, 1.0, up);
    float pRim = 0.0;
    float flatUp = smoothstep(0.97, 0.995, n.y);
    if (uPuddle > 0.005 && flatUp * expo > 0.0 && !foliage && vMat < 4.5) {
      float pd = puddleDepth(vWorld.xz, ao);
      puddle = smoothstep(0.0, 0.35, pd) * flatUp * expo * (1.0 - uSnow);
      pRim = smoothstep(-0.6, 0.0, pd) * (1.0 - smoothstep(0.0, 0.5, pd)) * flatUp * expo;   // soaked dark ring around the water
      float deep = smoothstep(0.3, 1.2, pd);
      wet = max(wet, pRim);
      albedo *= mix(1.0, 0.5, pRim);
      albedo = mix(albedo, vec3(dot(albedo, vec3(0.33))) * vec3(0.95, 0.97, 1.0), puddle * 0.5 * deep);   // murky water softens the bottom's texture
      albedo *= mix(1.0, 0.3, puddle * (0.6 + 0.4 * deep));   // standing water: dark wet bottom, so the sky mirror reads   // standing water: clear centre shows a dim, darker bottom
    }
    albedo *= 1.0 - 0.35 * wet * porous;
    rough = mix(rough, 0.25, wet * 0.8);
    if (puddle > 0.0) {
      nb = normalize(mix(nb, n, puddle));
      if (near > 0.001 && uRain > 0.01) {
        vec2 rp = ripples(vWorld.xz, uTime) * 0.22 * uRain * near;
        nb = normalize(nb + vec3(rp.x, 0.0, rp.y) * puddle);
      }
      rough = mix(rough, 0.02, puddle); f0 = mix(f0, 0.035, puddle); metal *= 1.0 - puddle;
      puddleOut = puddle;
    }
    // ---- snow cover
    if (uSnow > 0.01 && !plant) {
      snowAmt = uSnow * smoothstep(0.5, 0.9, n.y) * expo * clamp(0.75 + 0.8 * (vnoise(vWorld.xz * 0.7) - 0.5), 0.0, 1.0);
      albedo = mix(albedo, vec3(0.86, 0.9, 0.95), snowAmt);
      nb = normalize(mix(nb, n, snowAmt));
      rough = mix(rough, 0.5, snowAmt); f0 = mix(f0, 0.03, snowAmt); metal *= 1.0 - snowAmt;
    }
#endif
    vec3 specTint = mix(vec3(1.0), albedo / max(max(albedo.r, max(albedo.g, albedo.b)), 0.001), metal);
    albedo *= 1.0 - 0.6 * metal;
    float ndlG = dot(n, l);
    float selfSh = smoothstep(-0.05, 0.1, ndlG);
    float ndl = dot(nb, l);
    float diff = foliage ? (plant ? 0.75 : clamp((ndlG + 0.35) / 1.35, 0.0, 1.0)) : max(ndl, 0.0) * selfSh;
    // rough-diffuse retro-reflection (Burley-lite) + golden-hour warmth, POM self shadow
    float nvB = max(dot(nb, v), 0.0);
    float rv = p5(1.0 - nvB);
    diff *= 1.0 + rough * 0.25 * rv * max(dot(v, l), 0.0);
    vec3 golden = mix(vec3(1.10, 0.94, 0.78), vec3(1.0), smoothstep(0.08, 0.45, l.y));
    vec3 sun = uSunCol * golden * diff * sh * pomSh;
#if FAR
    // far chunks: POM/normal/GGX/sky sheen/SSS are already faded out by distance; compile them out entirely
    vec3 spec = vec3(0.0);
    float kd = 1.0;
    vec3 sss = vec3(0.0);
#else
    float specFade = mix(0.35, 1.0, near);   // calm far-away speculars (shimmer)
    vec3 spec = uSunCol * specTint * min(ggxSpec(nb, v, l, max(rough, 0.06), f0), 40.0) * sh * uSpecular * selfSh * pomSh * specFade;
    // sky reflection for glossy / wet materials
    float fresS = f0 + (1.0 - f0) * p5(1.0 - nvB);
    vec3 rdir = reflect(-v, nb);
    float horizon = clamp(1.0 + 1.3 * dot(rdir, n), 0.0, 1.0); horizon *= horizon;   // specular horizon occlusion
    if (rough < 0.8 || wet > 0.02 || puddle > 0.0)   // rough dry surfaces have no visible sky sheen: skip 3 pow()
      spec += specTint * toLin(skyCol(rdir)) * fresS * (1.0 - rough) * (1.0 - rough) * sky * mix(ao, 1.0, puddle) * uSpecular * horizon;
#if WET
    if (puddle > 0.0 && uRain > 0.01 && near > 0.001) spec += (uSkyHorL * 0.8 + uSunCol * 0.15) * rainSplash(vWorld.xz, uTime) * puddle * uRain * near * sky;
#endif
    float kd = 1.0 - fresS * (1.0 - rough);   // energy conservation: what reflects isn't diffused
    // snow sparkle: view-dependent glints on sunlit snow
    if (vMat > 4.5 && vMat < 5.5) {
      // glass & ice: cool tint, strong fresnel sky mirror, tight sun glint
      albedo *= vec3(0.9, 0.97, 1.05);
      float fg = 0.04 + 0.96 * p5(1.0 - max(dot(n, v), 0.0));
      spec += toLin(skyCol(rdir)) * fg * 0.8 * (0.3 + 0.7 * sky) * horizon * uSpecular;
      spec += uSunCol * pow(max(dot(reflect(-l, nb), v), 0.0), 700.0) * 25.0 * sh * selfSh * uSpecular;
    }
    if (metal > 0.3 && vMat > 3.5 && vMat < 4.5 && near > 0.001) {
      // ore sparkle: tiny twinkling glints on gem/metal pixels, lit by sun, torches or held light
      vec2 cell = floor(puv * ATLAS_PX);
      { // keep the glint hash in the legacy 16-tiles-per-row texel space so sparkle patterns don't depend on atlas size
        vec2 tc16 = floor(cell / 16.0), lc = cell - tc16 * 16.0; float ti = (ATLAS_N - 1.0 - tc16.y) * ATLAS_N + tc16.x;
        cell = vec2(mod(ti, 16.0) * 16.0, 256.0 - (floor(ti / 16.0) + 1.0) * 16.0) + lc; }
      float hs = hash12(cell + floor(v.xz * 5.0) * 17.0);
      float tw = step(0.93, hs) * pow(0.5 + 0.5 * sin(uTime * 5.0 + hash12(cell) * 40.0), 6.0);
      spec += specTint * tw * metal * near * (uSunCol * sh * selfSh + torch + amb * 3.0) * 3.0;
    }
#if WET
    if (snowAmt > 0.0) spec += uSunCol * snowAmt * step(0.985, hash12(floor(vWorld.xz * 16.0) + floor(v.xz * 8.0) * 13.0)) * 4.0 * sh * selfSh;
#endif
    // subsurface translucency for foliage when backlit
    vec3 sss = vec3(0.0);
    if (foliage) {
      float back = pow(max(dot(-v, l), 0.0), 4.0);
      float thru = plant ? 0.6 : max(-ndlG, 0.0) * 0.5 + 0.5;
      sss = uSunCol * albedo * vec3(1.0, 1.1, 0.6) * (back * 1.6 * thru + 0.12) * sh;
      if (leaves) sss *= mix(vec3(1.45, 0.85, 0.42), vec3(1.0), smoothstep(0.04, 0.35, l.y));   // amber leaf glow at sunset
    }
#endif
    // shadow colour grading: open-sky shade picks up blue sky fill
    vec3 shadeTint = mix(vec3(0.90, 0.97, 1.12), vec3(1.0), clamp(clamp(sh, 0.0, 1.0) * sunUp + (1.0 - expo), 0.0, 1.0));
    col = albedo * kd * (amb * cav * shadeTint + sun + torch) + sss + spec;
    if (plant) {
      // thin cross plants (flowers!) ignore N.L, so with a low sun + backlit SSS their saturated petals out-shine the ground
      // and cross the bloom threshold. Cap them to what a sunlit white top face would receive - only real emissives bloom.
      float sunM = max(uSunCol.r, max(uSunCol.g, uSunCol.b)) * sh * clamp(l.y * 1.4 + 0.3, 0.3, 1.0);
      float capP = 0.9 * (sunM + max(amb.r, max(amb.g, amb.b)) + max(torch.r, max(torch.g, torch.b))) + 0.02;
      float mP = max(col.r, max(col.g, col.b));
      col *= min(1.0, capP / max(mP, 1e-4));
    }
    // ---- underwater: caustics + depth absorption (approximate: below sea level and open to the sky)
    if (vWorld.y < uSeaLevel - 0.02 && sky > 0.3) {
      float dep = uSeaLevel - vWorld.y;
      float uwM = smoothstep(0.3, 0.8, sky);
      if (vDepth < 64.0) {
        vec2 cp = (vWorld.xz + uSunDir.xz / max(uSunDir.y, 0.2) * dep) * 0.9;
        vec3 ca = uCaustics > 0.5 ? causticC(cp, uTime * 1.2) : vec3(caustic(cp, uTime * 1.2));
        col += albedo * uSunCol * ca * max(sh, 0.0) * max(dot(n, uSunDir), 0.0) * 1.6 * exp(-dep * 0.15) * uwM * (1.0 - smoothstep(40.0, 64.0, vDepth));
      }
      vec3 absorb = exp(-dep * vec3(0.30, 0.10, 0.06));
      col = mix(col, col * absorb, uwM);
    }
    // ---- lightning flash
    col += albedo * vec3(0.75, 0.82, 1.0) * uFlash * 5.0 * sky * ao * (0.5 + 0.5 * max(n.y, 0.0));
  }
  col = applyFog(col, v, f);
  // alpha 0.8..1 on opaque terrain flags puddle water for the SSR pass (water itself uses 0.5)
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), uAlpha > 0.99 && puddleOut > 0.01 ? mix(1.0, 0.8, puddleOut) * (1.0 - f) + f : c.a * uAlpha);
#endif
}`;
const PL_MAX = 12;   // nearest block lights uploaded to the chunk shader each frame
const plPos = Array.from({ length: PL_MAX }, () => new THREE.Vector3(0, -1000, 0));
const plCol = Array.from({ length: PL_MAX }, () => new THREE.Vector3(0, 0, 0));
const plMeta = Array.from({ length: PL_MAX }, () => new THREE.Vector4(0, 1, 0, 1));   // x flicker, y range, z phase, w speed
const chunkShared = {
  uDay: { value: 1 }, uFogColor: { value: new THREE.Color() }, uFogNear: { value: 50 }, uFogFar: { value: 100 }, uMinLight: { value: 0.045 },
  uMode: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uAmbCol: { value: new THREE.Color() },
  uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 2048 }, uTime: { value: 0 },
  uShadowSoft: { value: 100 }, uSpecular: { value: 1 }, uFogHeight: { value: 64 }, uFogDensity: { value: 0.0025 },
  uTorchCol: { value: new THREE.Vector3(1.0, 0.58, 0.26) },
  uWet: { value: 0 }, uPuddle: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uFlash: { value: 0 }, uSeaLevel: { value: 32.0 }, uWaterWave: { value: 1 }, uFoam: { value: 1 }, uGlow: { value: 1 },
  uPlayerLight: { value: new THREE.Vector4(0, 0, 0, 0) },   // xyz world pos, w strength 0..1 (held torch etc.)
  uDimAmb: { value: new THREE.Color(0, 0, 0) },             // dimension ambient light (nether glow / end dusk), 0 in the overworld
  uFogColorL: { value: new THREE.Color() }, uSkyHorL: { value: new THREE.Color() }, uSkyTopL: { value: new THREE.Color() }, uDimAmbL: { value: new THREE.Color() },
  uCaustics: { value: 1 },
  uPointOn: { value: 1 }, uLightN: { value: 0 }, uFlicker: { value: 1 }, uBounce: { value: 1 },
  uCaveFill: { value: 0.10 }, uCaveCol: { value: new THREE.Vector3(0.32, 0.38, 0.52) },
  uLightPos: { value: plPos }, uLightCol: { value: plCol }, uLightMeta: { value: plMeta },
};
// a 1x1 black texture parked in unused sampler slots (a sampler must never point at the render target being drawn)
const blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blackTex.needsUpdate = true;
chunkShared.uMirN = { value: 0 };
chunkShared.uMirMat = { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) };
chunkShared.uMirPlane = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };
for (let i = 0; i < 4; i++) chunkShared['uMirTex' + i] = { value: blackTex };

// ================= interactive water (Options > "Realistic water movement", off by default) =================
// A 2D wave-equation heightfield (4 cells per block, 32x32 blocks) that follows the player. Jumping in, swimming,
// walking through shallows and mobs wading push the surface; the rings spread, bounce and fade. The water shader
// reads the heightfield's gradient as extra surface normal, so reflections, refraction and glints all ripple.
const WSIM_N = 128, WSIM_CPB = 4, WSIM_SIZE = WSIM_N / WSIM_CPB;
const wsim = { h: new Float32Array(WSIM_N * WSIM_N), p: new Float32Array(WSIM_N * WSIM_N), px: new Uint8Array(WSIM_N * WSIM_N),
  x0: 0, z0: 0, acc: 0, last: 0, surfY: -999, wasIn: false, idle: 0, mobLast: new WeakMap() };
// single-channel (16 KB instead of 64 KB per upload); the shader only reads .r, which luminance replicates
const wsimTex = new THREE.DataTexture(wsim.px, WSIM_N, WSIM_N, THREE.LuminanceFormat);
wsimTex.unpackAlignment = 1;
wsimTex.magFilter = wsimTex.minFilter = THREE.LinearFilter; wsimTex.wrapS = wsimTex.wrapT = THREE.ClampToEdgeWrapping;
// boundary mask (per cell, RGBA8): r = wall (no water at the surface: shore, block, or a wading entity), g/b = current
// (128 + cells-per-step * 400). Block part rebuilt on recentre / surface change / nearby block edits; entities every frame.
const wsimBlk = new Uint8Array(WSIM_N * WSIM_N), wsimMask = new Uint8Array(WSIM_N * WSIM_N * 4);
const wsimFlow = new Float32Array(WSIM_SIZE * WSIM_SIZE * 2);
const wsimMaskTex = new THREE.DataTexture(wsimMask, WSIM_N, WSIM_N, THREE.RGBAFormat);
wsimMaskTex.magFilter = wsimMaskTex.minFilter = THREE.NearestFilter;
let wsimMaskDirty = true, wsimMaskY = null, wsimMaskT = 0;
function wsimBlockChanged(x, y, z) {
  if (x >= wsim.x0 - 1 && x <= wsim.x0 + WSIM_SIZE && z >= wsim.z0 - 1 && z <= wsim.z0 + WSIM_SIZE) wsimMaskDirty = true;
}
chunkShared.tWSim = { value: blackTex };
chunkShared.uWSim = { value: new THREE.Vector4(0, 0, WSIM_SIZE, 0) };   // xy world origin, z size in blocks, w on
chunkShared.uWSimY = { value: -999 };
// water surface height at a column near y (top block of the water body + 0.875), or null when not in water
function wsimSurface(x, y, z) {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (let by = Math.floor(y) - 1; by <= Math.floor(y) + 2; by++) {
    if (isWater(getBlock(bx, by, bz)) && !isWater(getBlock(bx, by + 1, bz))) return by + 0.875;
  }
  return null;
}
// Options > Graphics > Water "GPU water ripples": the same wave equation stepped in a ping-pong render target
// (RG = newest / previous height), disturbances applied in a pre-pass, encoded into an 8-bit texture like the CPU path.
const WGPU = (() => {
  let rt = null, disp = null, idx = 0, broken = false, qScene = null, qCam = null, stepMat = null, encMat = null, qMesh = null;
  const pushes = [], shift = [0, 0];
  const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const STEP_FS = `
uniform sampler2D tPrev; uniform sampler2D tMask; uniform vec2 uShift; uniform float uStep; uniform vec4 uPush[16]; uniform vec4 uPushD[16]; uniform int uNP;
const float N = ${WSIM_N}.0;
vec2 get(vec2 c){ if (c.x < 0.0 || c.y < 0.0 || c.x > N - 1.0 || c.y > N - 1.0) return vec2(0.0); return texture2D(tPrev, (c + 0.5) / N).rg; }
// mask texel: r = wall (shore / block / entity), g,b = surface flow in cells per step (128 = 0)
vec4 msk(vec2 c){ return texture2D(tMask, (c + 0.5) / N); }
float nb(vec2 c, float hc){ return msk(c).r > 0.5 ? hc : get(c).x; }   // walls reflect: mirror the centre value (no flux)
void main(){
  vec2 cell = floor(gl_FragCoord.xy);
  if (cell.x < 1.0 || cell.y < 1.0 || cell.x > N - 2.0 || cell.y > N - 2.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  if (uStep < 0.5) {
    vec2 hc = get(cell + uShift);
    float push = 0.0;
    for (int i = 0; i < 16; i++) { if (i >= uNP) break; vec4 q = uPush[i]; vec4 dd = uPushD[i]; vec2 d = cell - q.xy;
      float al = dot(d, dd.xy), pe = dot(d, vec2(-dd.y, dd.x)); float d2 = (al * al / (dd.z * dd.z) + pe * pe) / (q.w * q.w);
      if (d2 <= 1.0) push += q.z * (1.0 - d2) * (1.0 - d2); }
    gl_FragColor = vec4(hc.x - push, hc.y, 0.0, 1.0); return;
  }
  vec4 m = msk(cell);
  if (m.r > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 hc = get(cell);
  float l = nb(cell + vec2(-1.0, 0.0), hc.x), r = nb(cell + vec2(1.0, 0.0), hc.x), dn = nb(cell + vec2(0.0, -1.0), hc.x), up = nb(cell + vec2(0.0, 1.0), hc.x);
  float lap = l + r + dn + up - 4.0 * hc.x;
  vec2 u = (m.gb * 255.0 - 128.0) / 400.0;   // upwind advection by the current
  float adv = (u.x > 0.0 ? u.x * (hc.x - l) : u.x * (r - hc.x)) + (u.y > 0.0 ? u.y * (hc.x - dn) : u.y * (up - hc.x));
  gl_FragColor = vec4((2.0 * hc.x - hc.y + 0.22 * lap - adv) * 0.982, hc.x, 0.0, 1.0);
}`;
  const ENC_FS = `uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = vec4(clamp((128.0 + texture2D(tSrc, vUv).r * 40.0) / 255.0, 0.0, 1.0), 0.0, 0.0, 1.0); }`;
  function init() {
    if (rt) return true; if (broken || typeof renderer === 'undefined') return false;
    try {
      const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      rt = [new THREE.WebGLRenderTarget(WSIM_N, WSIM_N, o), new THREE.WebGLRenderTarget(WSIM_N, WSIM_N, o)];
      disp = new THREE.WebGLRenderTarget(WSIM_N, WSIM_N, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      stepMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: STEP_FS, depthTest: false, depthWrite: false,
        uniforms: { tPrev: { value: null }, tMask: { value: wsimMaskTex }, uShift: { value: new THREE.Vector2() }, uStep: { value: 0 }, uPush: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
          uPushD: { value: Array.from({ length: 16 }, () => new THREE.Vector4(1, 0, 1, 0)) }, uNP: { value: 0 } } });
      encMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: ENC_FS, depthTest: false, depthWrite: false, uniforms: { tSrc: { value: null } } });
      qScene = new THREE.Scene(); qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      qMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), stepMat); qMesh.frustumCulled = false; qScene.add(qMesh);
      reset();
    } catch (e) { console.warn('GPU water ripples unavailable, using the CPU simulation', e); broken = true; rt = null; }
    return !!rt;
  }
  function reset() {
    const prev = renderer.getRenderTarget();
    stepMat.uniforms.uStep.value = 0; stepMat.uniforms.uNP.value = 0; stepMat.uniforms.uShift.value.set(1e5, 1e5);   // shifted out of range = zeros
    for (const t of rt) { stepMat.uniforms.tPrev.value = rt[0].texture === t.texture ? rt[1].texture : rt[0].texture; qMesh.material = stepMat; renderer.setRenderTarget(t); renderer.render(qScene, qCam); }
    renderer.setRenderTarget(prev); pushes.length = 0; shift[0] = shift[1] = 0;
  }
  function push(cx, cz, amp, r, dx = 1, dz = 0, el = 1) { if (pushes.length < 16) pushes.push([cx, cz, amp, r, dx, dz, el]); }
  function addShift(dx, dz) { shift[0] += dx; shift[1] += dz; }
  // apply queued pushes / recentring, then `steps` integration steps; returns the display texture
  function run(steps) {
    const prev = renderer.getRenderTarget(), u = stepMat.uniforms;
    qMesh.material = stepMat;
    const go = () => { u.tPrev.value = rt[idx].texture; idx ^= 1; renderer.setRenderTarget(rt[idx]); renderer.render(qScene, qCam); };
    let dirty = false;
    if (pushes.length || shift[0] || shift[1]) {
      u.uStep.value = 0; u.uShift.value.set(shift[0], shift[1]); u.uNP.value = pushes.length;
      pushes.forEach((q, i) => { u.uPush.value[i].set(q[0], q[1], q[2], q[3]); u.uPushD.value[i].set(q[4], q[5], q[6], 0); });
      go(); pushes.length = 0; shift[0] = shift[1] = 0; dirty = true;
    }
    u.uStep.value = 1; u.uShift.value.set(0, 0); u.uNP.value = 0;
    for (let i = 0; i < steps; i++) { go(); dirty = true; }
    if (dirty) { encMat.uniforms.tSrc.value = rt[idx].texture; qMesh.material = encMat; renderer.setRenderTarget(disp); renderer.render(qScene, qCam); qMesh.material = stepMat; }
    renderer.setRenderTarget(prev);
    return disp.texture;
  }
  return { init, run, push, addShift, reset, get ok() { return !broken; } };
})();
// push the surface down by amp in an ellipse of radius rad (blocks), stretched `el` times along (dx, dz)
function wsimPush(x, z, amp, rad, dx = 1, dz = 0, el = 1) {
  const cx = (x - wsim.x0) * WSIM_CPB, cz = (z - wsim.z0) * WSIM_CPB, r = Math.max(1, rad * WSIM_CPB), ri = Math.ceil(r * Math.max(1, el));
  if (wsim.gpu) { WGPU.push(cx, cz, amp, r, dx, dz, el); return; }
  for (let j = -ri; j <= ri; j++) for (let i = -ri; i <= ri; i++) {
    const gx = Math.round(cx) + i, gz = Math.round(cz) + j;
    if (gx < 1 || gz < 1 || gx >= WSIM_N - 1 || gz >= WSIM_N - 1) continue;
    const ox = gx - cx, oz = gz - cz, al = ox * dx + oz * dz, pe = -ox * dz + oz * dx;
    const d2 = (al * al / (el * el) + pe * pe) / (r * r); if (d2 > 1) continue;
    wsim.h[gz * WSIM_N + gx] -= amp * (1 - d2) * (1 - d2);
  }
}
// a moving body in the water: a raised bow wave ahead, a trough stretched along the hull, and two arms angled
// backwards (the travelling source turns those into a V-shaped wake)
function wsimWake(x, z, vx, vz, amp, rad) {
  const s = Math.hypot(vx, vz); if (s < 1e-3) return;
  const dx = vx / s, dz = vz / s, el = Math.min(2.6, 1 + s * 0.3);
  wsimPush(x + dx * rad * 1.1, z + dz * rad * 1.1, -amp * 0.8, rad * 0.8, -dz, dx, 1.6);      // bow: ridge across the heading
  wsimPush(x - dx * rad * 0.3, z - dz * rad * 0.3, amp, rad * 0.75, dx, dz, el);             // hull trough
  const bx = x - dx * rad * 1.3, bz = z - dz * rad * 1.3, sp = rad * 0.75;                   // the arms (about 20 degrees)
  for (const sd of [-1, 1]) {
    const ax = bx - dz * sp * sd, az = bz + dx * sp * sd, k = 0.94, c = 0.34 * sd;
    const ux = dx * k - dz * c, uz = dz * k + dx * c;
    wsimPush(ax, az, -amp * 0.45, rad * 0.5, ux, uz, 2.2);
  }
}
function wsimRecenter(px, pz) {
  const nx = Math.floor(px) - WSIM_SIZE / 2, nz = Math.floor(pz) - WSIM_SIZE / 2;
  const dx = (nx - wsim.x0) * WSIM_CPB, dz = (nz - wsim.z0) * WSIM_CPB;
  if (!dx && !dz) return;
  wsimMaskDirty = true;
  if (wsim.gpu) { WGPU.addShift(dx, dz); wsim.x0 = nx; wsim.z0 = nz; return; }
  const N = WSIM_N, h2 = new Float32Array(N * N), p2 = new Float32Array(N * N);
  if (Math.abs(dx) < N && Math.abs(dz) < N) for (let z = 0; z < N; z++) {
    const sz = z + dz; if (sz < 0 || sz >= N) continue;
    for (let x = 0; x < N; x++) { const sx = x + dx; if (sx < 0 || sx >= N) continue; h2[z * N + x] = wsim.h[sz * N + sx]; p2[z * N + x] = wsim.p[sz * N + sx]; }
  }
  wsim.h = h2; wsim.p = p2; wsim.x0 = nx; wsim.z0 = nz;
}
// static part of the mask: a block column is a wall when the block at the surface level is not water
// (shoreline, a block sticking out, an island); open water also records its current (waterFlowVec)
function wsimBuildBlockMask() {
  wsimMaskDirty = false; wsimMaskY = wsim.surfY;
  const N = WSIM_N, C = WSIM_CPB, S2 = WSIM_SIZE;
  if (wsim.surfY === -999) { wsimBlk.fill(0); wsimFlow.fill(0); return; }
  const wy = Math.floor(wsim.surfY);
  for (let bz = 0; bz < S2; bz++) for (let bx = 0; bx < S2; bx++) {
    const X = wsim.x0 + bx, Z = wsim.z0 + bz, wet = isWater(getBlock(X, wy, Z)), wall = wet ? 0 : 1;
    let fx = 0, fz = 0;
    if (wet && typeof waterFlowVec === 'function') { const f = waterFlowVec(X, wy, Z); fx = f[0] * 0.8; fz = f[1] * 0.8; }
    wsimFlow[(bz * S2 + bx) * 2] = fx; wsimFlow[(bz * S2 + bx) * 2 + 1] = fz;
    for (let j = 0; j < C; j++) { const row = (bz * C + j) * N + bx * C; for (let i = 0; i < C; i++) wsimBlk[row + i] = wall; }
  }
}
// full mask = blocks + bodies standing in the water (players / mobs are obstacles the ripples bend around)
function wsimBuildMask(bodies) {
  const N = WSIM_N, C = WSIM_CPB, S2 = WSIM_SIZE, m = wsimMask;
  for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
    const i = gz * N + gx, j = i * 4, f = ((gz / C | 0) * S2 + (gx / C | 0)) * 2;
    m[j] = wsimBlk[i] ? 255 : 0;
    m[j + 1] = Math.max(0, Math.min(255, 128 + wsimFlow[f] * 400)); m[j + 2] = Math.max(0, Math.min(255, 128 + wsimFlow[f + 1] * 400)); m[j + 3] = 255;
  }
  for (const [x, z, r] of bodies) {
    const cx = (x - wsim.x0) * C, cz = (z - wsim.z0) * C, rc = r * C, ri = Math.ceil(rc);
    for (let j = -ri; j <= ri; j++) for (let i = -ri; i <= ri; i++) {
      const gx = Math.round(cx) + i, gz = Math.round(cz) + j;
      if (gx < 1 || gz < 1 || gx >= N - 1 || gz >= N - 1 || (gx + 0.5 - cx) ** 2 + (gz + 0.5 - cz) ** 2 > rc * rc) continue;
      m[(gz * N + gx) * 4] = 255;
    }
  }
  wsimMaskTex.needsUpdate = true;
}
// called once per frame from the render loop (shader mode)
function waterSimUpdate(nowMs) {
  const U = chunkShared;
  const on = !!S.waterPhysics && U.uMode.value > 0.5 && !currentDim;
  const dt = Math.min(0.1, Math.max(0, (nowMs - (wsim.last || nowMs)) / 1000)); wsim.last = nowMs;
  if (!on) { U.uWSim.value.w = 0; U.tWSim.value = blackTex; return; }
  const gpu = !!S.waterGpu && WGPU.init();
  if (gpu !== !!wsim.gpu) { wsim.gpu = gpu; U.uWSim.value.w = 0; wsim.h.fill(0); wsim.p.fill(0); wsimMaskDirty = true; if (gpu) WGPU.reset(); }   // switching paths starts calm
  const pp = player.pos, pv = player.vel || { x: 0, y: 0, z: 0 };
  const far = Math.abs(pp.x - (wsim.x0 + WSIM_SIZE / 2)) > 4 || Math.abs(pp.z - (wsim.z0 + WSIM_SIZE / 2)) > 4;
  if (far || U.uWSim.value.w === 0) wsimRecenter(pp.x, pp.z);
  const bodies = [];
  // --- disturbances: the player ---
  const sy = wsimSurface(pp.x, pp.y + 0.9, pp.z);
  const touching = sy !== null && pp.y < sy + 0.25 && pp.y + 1.8 > sy - 0.35;
  let active = false;
  if (touching) {
    wsim.surfY = sy;
    const hs = Math.hypot(pv.x, pv.z);
    if (!wsim.wasIn && pv.y < -1.5) wsimPush(pp.x, pp.z, Math.min(3.5, -pv.y * 0.35), Math.min(1.6, 0.6 + -pv.y * 0.06));   // splash-down
    if (hs > 0.25) wsimWake(pp.x, pp.z, pv.x, pv.z, Math.min(0.35, hs * 0.05) * dt * 30, 0.45);   // bow wave + V wake
    if (Math.abs(pv.y) > 0.6) wsimPush(pp.x, pp.z, pv.y * 0.04 * dt * 30, 0.4);       // bobbing / treading water
    if (pp.y < sy - 0.2) bodies.push([pp.x, pp.z, 0.28]);
    active = true;
  }
  if (!touching && wsim.wasIn && pv.y > 1.5 && sy === null) wsimPush(pp.x, pp.z, -0.8, 0.6);   // jumping out
  wsim.wasIn = touching;
  // --- disturbances: mobs wading or swimming nearby ---
  if (typeof mobs !== 'undefined') for (const m of mobs) {
    const q = m.pos; if (!q || Math.abs(q.x - pp.x) > 14 || Math.abs(q.z - pp.z) > 14) continue;
    const last = wsim.mobLast.get(m); wsim.mobLast.set(m, { x: q.x, y: q.y, z: q.z });
    if (!last) continue;
    const ms = wsimSurface(q.x, q.y + 0.5, q.z); if (ms === null || q.y > ms + 0.2 || q.y + 1.2 < ms - 0.3) continue;
    if (wsim.surfY === -999) wsim.surfY = ms;
    const id = 1 / Math.max(dt, 1e-3), vx = (q.x - last.x) * id, vz = (q.z - last.z) * id, sp = Math.hypot(vx, vz), vy = (q.y - last.y) * id;
    if (sp > 0.2 && sp < 30) wsimWake(q.x, q.z, vx, vz, Math.min(0.3, sp * 0.04) * dt * 30, 0.4);
    if (vy < -3) wsimPush(q.x, q.z, Math.min(2, -vy * 0.25), 0.8);
    if (q.y < ms - 0.2 && !(m.def && m.def.aquatic)) bodies.push([q.x, q.z, Math.min(0.6, (m.def && m.def.hw) || 0.3)]);
    active = true;
  }
  if (active) wsim.idle = 0; else wsim.idle += dt;
  // --- boundaries: rebuild the block mask when the grid moved, the surface level changed, nearby blocks changed, or every 2 s ---
  wsimMaskT += dt;
  if (wsimMaskDirty || wsimMaskY !== wsim.surfY || wsimMaskT > 2) { wsimMaskT = 0; wsimBuildBlockMask(); }
  if (wsim.idle < 12) wsimBuildMask(bodies);
  // --- integrate at a fixed 30 Hz: h' = 2h - p + c^2 * laplacian (walls reflect), damped, advected by the current ---
  wsim.acc = Math.min(wsim.acc + dt, 0.2);
  const N = WSIM_N, C2 = 0.22, DAMP = 0.982, M = wsimMask;
  let steps = 0;
  while (wsim.acc >= 1 / 30 && wsim.idle < 12) {
    wsim.acc -= 1 / 30; steps++;
    if (gpu) continue;
    const h = wsim.h, p = wsim.p;
    for (let z = 1; z < N - 1; z++) {
      const row = z * N;
      for (let x = 1; x < N - 1; x++) {
        const i = row + x, j = i * 4;
        if (M[j]) { p[i] = 0; h[i] = 0; continue; }
        const c = h[i];
        const l = M[j - 4] ? c : h[i - 1], r = M[j + 4] ? c : h[i + 1], d = M[j - N * 4] ? c : h[i - N], u = M[j + N * 4] ? c : h[i + N];
        const ux = (M[j + 1] - 128) / 400, uz = (M[j + 2] - 128) / 400;
        const adv = (ux > 0 ? ux * (c - l) : ux * (r - c)) + (uz > 0 ? uz * (c - d) : uz * (u - c));
        p[i] = (2 * c - p[i] + C2 * (l + r + d + u - 4 * c) - adv) * DAMP;
      }
    }
    wsim.h = p; wsim.p = h;   // swap: p now holds the newest field
  }
  if (gpu) { U.tWSim.value = WGPU.run(steps); U.uWSim.value.set(wsim.x0, wsim.z0, WSIM_SIZE, 1); U.uWSimY.value = wsim.surfY; return; }
  if (steps) {
    const h = wsim.h, px = wsim.px;
    for (let i = 0; i < N * N; i++) { const v = 128 + h[i] * 40; px[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
    wsimTex.needsUpdate = true;
  }
  U.tWSim.value = wsimTex; U.uWSim.value.set(wsim.x0, wsim.z0, WSIM_SIZE, 1); U.uWSimY.value = wsim.surfY;
}
// Greedy-meshed chunks (Options > Graphics > Optimizations): merged faces carry aRep = texture repeat coords across the
// merged quad (-1 on ordinary faces). The fragment shader rebuilds a per-block atlas UV (gUv) from it; derivatives keep
// using the continuous vUv so filtering offsets stay inside the tile.
const GREEDY_VS = chunkVS.replace('varying vec2 vUv;', 'varying vec2 vUv; attribute vec2 aRep; varying vec2 vRep;').replace('vUv = uv;', 'vUv = uv; vRep = aRep;');
const GREEDY_FS = chunkFS.replace(/\bvUv\b/g, 'gUv').replace(/dFd([xy])\(gUv\)/g, 'dFd$1(vUv)')
  .replace('varying vec2 gUv;', 'varying vec2 vUv; varying vec2 vRep; vec2 gUv;')
  .replace(/void main\(\)\{/, 'void main(){\n  gUv = vRep.x < -0.5 ? vUv : floor(vUv * ATLAS_N) / ATLAS_N + (fract(vRep) * 0.996 + 0.002) / ATLAS_N;');
function mkChunkMat(o) {
  return new THREE.ShaderMaterial({
    uniforms: { ...chunkShared, map: { value: atlasTex }, uAlpha: { value: o.alpha || 1 }, uAlphaTest: { value: o.alphaTest || 0 }, uWater: { value: o.water ? 1 : 0 },
      tRefr: { value: blackTex }, uRefrOn: { value: 0 }, uViewSize: { value: new THREE.Vector2(1, 1) }, uProjM: { value: new THREE.Matrix4() },
      tPlanar: { value: blackTex }, uPlanarMat: { value: new THREE.Matrix4() }, uPlanarY: { value: 0 }, uPlanarOn: { value: 0 } },
    vertexShader: o.greedy ? GREEDY_VS : chunkVS, fragmentShader: o.greedy ? GREEDY_FS : chunkFS, transparent: !!o.transparent, depthWrite: !o.transparent, side: o.side || THREE.FrontSide,
    defines: Object.assign({ SP: 0, MIRRORS: 0, WET: 0, REFR: 0, FAR: o.far ? 1 : 0 }, o.water ? { WATER_MAT: 1 } : {}),
  });
}
// Shader variants: a GPU only runs code it can reach, but software rasterizers (and some mobile drivers) pay for every branch.
// So each chunk program contains just its path: SP 0 = fast classic / 1 = shader pipeline, water code only in the water
// material, mirror code only once a mirror has been seen this session (sticky: no recompiles walking in and out of range),
// the rain/puddle/snow surface code only while the weather actually drives it (WET), and the water shader only carries the
// physically-based refraction path while nothing needs the fallback one (REFR: mirrors render water without a refraction
// snapshot, so the plain path comes back as soon as one can appear - rare, and it recompiles together with MIRRORS).
let mirrorsSeen = false;
// the variant defines for renderer mode sp (1 = shaders); also used by the shader warm-up in main.js (SHWARM).
// Fills one reused object: syncChunkDefines runs twice a frame and should not allocate.
const _chunkDefs = { SP: 0, MIRRORS: 0, WET: 0, REFR: 0 };
function chunkDefineSet(sp) {
  const U = chunkShared, D = _chunkDefs;
  D.SP = sp; D.MIRRORS = mirrorsSeen ? 1 : 0;
  D.WET = (U.uWet.value > 0.001 || U.uPuddle.value > 0.005 || U.uRain.value > 0.01 || U.uSnow.value > 0.01) ? 1 : 0;
  // "High-quality water" always compiles the refraction path; planar reflections are sampled inside it, so the two no
  // longer cancel each other. uRefrOn still picks the safe fallback while drawing mirror passes.
  D.REFR = sp && ((S.waterHQ ?? false) || (S.waterFancy ?? true)) ? 1 : 0;
  return D;
}
function syncChunkDefines() {
  if (mirrorChunks.size) mirrorsSeen = true;
  const D = chunkDefineSet(chunkShared.uMode.value > 0.5 ? 1 : 0), sp = D.SP, mi = D.MIRRORS, wet = D.WET, refr = D.REFR;
  for (const m of chunkMats) {
    const d = m.defines;
    if (d.SP !== sp || d.MIRRORS !== mi || d.WET !== wet || d.REFR !== refr) { d.SP = sp; d.MIRRORS = mi; d.WET = wet; d.REFR = refr; m.needsUpdate = true; }
  }
}
const matOpaque = mkChunkMat({ alphaTest: 0.5 });
const matWater = mkChunkMat({ transparent: true, alpha: 0.78, side: THREE.DoubleSide, water: true });
const matOpaqueG = mkChunkMat({ alphaTest: 0.5, greedy: true });
const matOpaqueFar = mkChunkMat({ alphaTest: 0.5, far: true });
const matOpaqueGFar = mkChunkMat({ alphaTest: 0.5, greedy: true, far: true });
const chunkMats = [matOpaque, matWater, matOpaqueG, matOpaqueFar, matOpaqueGFar];

function softSky(x, y, z) {
  if (skyAt(x, y, z)) return 1;
  if (skyAt(x + 1, y, z) || skyAt(x - 1, y, z) || skyAt(x, y, z + 1) || skyAt(x, y, z - 1)) return 0.6;
  if (skyAt(x + 2, y + 1, z) || skyAt(x - 2, y + 1, z) || skyAt(x, y + 1, z + 2) || skyAt(x, y + 1, z - 2)) return 0.3;
  return 0;
}
// blocked-light lists for the 3x3 chunk neighbourhood, cached until any chunk's light list changes (lightsRev). Mobs and
// fish ask for this every frame; without the cache each request rebuilt the same array.
let lightsRev = 0, nlCache = new Map();
function nearbyLights(cx, cz) {
  const key = (cx + 32768) * 65536 + (cz + 32768), hit = nlCache.get(key);
  if (hit && hit.rev === lightsRev) return hit.list;
  const L = [], x0 = cx * CS - 15, x1 = cx * CS + CS + 15, z0 = cz * CS - 15, z1 = cz * CS + CS + 15;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const c = chunks.get(ck(cx + dx, cz + dz)); if (!c) continue;
    for (const l of c.lights) if (l[0] > x0 && l[0] < x1 && l[2] > z0 && l[2] < z1) L.push(l);
  }
  if (nlCache.size > 4096) nlCache.clear();
  nlCache.set(key, { rev: lightsRev, list: L });
  return L;
}
// Gather the nearest block lights for the chunk shader. This is the CPU half of the dynamic point-light system:
// 12 brightest-nearest emitters are uploaded with their own colour/range/flicker, so a torch shades the wall it is next
// to instead of only raising a light-level scalar. Throttled to ~8 Hz; moving a block or a light changing forces a refill.
let plLast = 0, plRev = -1, plCX = 1e9, plCY = 1e9, plCZ = 1e9;
const plBestL = new Array(PL_MAX), plBestS = new Float32Array(PL_MAX);
function updatePointLights(cam) {
  const cfg = (typeof S !== 'undefined') ? S : {};
  chunkShared.uPointOn.value = cfg.pointLights === false ? 0 : 1;
  chunkShared.uFlicker.value = cfg.lightFlicker === false ? 0 : 1;
  chunkShared.uBounce.value = cfg.bounceLight === false ? 0 : 1;
  chunkShared.uCaveFill.value = Math.max(0, Math.min(0.5, +cfg.caveAmbient || 0));
  const on = chunkShared.uPointOn.value > 0.5;
  if (!on) { chunkShared.uLightN.value = 0; return; }
  const now = performance.now(), cp = cam.position;
  const moved = (cp.x - plCX) * (cp.x - plCX) + (cp.y - plCY) * (cp.y - plCY) + (cp.z - plCZ) * (cp.z - plCZ);
  if (lightsRev === plRev && now - plLast < 120 && moved < 2.25) return;
  plLast = now; plRev = lightsRev; plCX = cp.x; plCY = cp.y; plCZ = cp.z;
  let n = 0;
  const range = 46 * 46;
  for (const c of chunks.values()) {
    const ls = c.lights; if (!ls || !ls.length) continue;
    const bx = c.cx * CS + 8, bz = c.cz * CS + 8;
    const bdx = bx - cp.x, bdz = bz - cp.z;
    if (bdx * bdx + bdz * bdz > 52 * 52) continue;
    for (let k = 0; k < ls.length; k++) {
      const l = ls[k];
      const dx = l[0] - cp.x, dy = l[1] - cp.y, dz = l[2] - cp.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > range) continue;
      const lvl = l[3] || 1;
      const score = d2 / (0.55 + lvl * 0.075);   // prefer brighter lights at a similar distance
      if (n < PL_MAX) {
        let j = n++;
        plBestL[j] = l; plBestS[j] = score;
        while (j > 0 && plBestS[j - 1] > plBestS[j]) {
          const tl = plBestL[j - 1], ts = plBestS[j - 1];
          plBestL[j - 1] = plBestL[j]; plBestS[j - 1] = plBestS[j];
          plBestL[j] = tl; plBestS[j] = ts; j--;
        }
      } else if (score < plBestS[PL_MAX - 1]) {
        let j = PL_MAX - 1; plBestL[j] = l; plBestS[j] = score;
        while (j > 0 && plBestS[j - 1] > plBestS[j]) {
          const tl = plBestL[j - 1], ts = plBestS[j - 1];
          plBestL[j - 1] = plBestL[j]; plBestS[j - 1] = plBestS[j];
          plBestL[j] = tl; plBestS[j] = ts; j--;
        }
      }
    }
  }
  const flickOn = cfg.lightFlicker === false ? 0 : 1;
  for (let i = 0; i < PL_MAX; i++) {
    if (i >= n) { plCol[i].set(0, 0, 0); plMeta[i].set(0, 1, 0, 1); continue; }
    const l = plBestL[i], style = LIGHT_STYLE[l[4]] || LIGHT_STYLE[0];
    const lvl = l[3] || 1;
    plPos[i].set(l[0], l[1], l[2]);
    const inten = 0.10 + lvl * 0.035;
    plCol[i].set(style[0] * inten, style[1] * inten, style[2] * inten);
    const phase = (l[0] * 0.73 + l[1] * 1.31 + l[2] * 0.37) % 6.2831853;
    plMeta[i].set(style[3] * flickOn, 3.5 + lvl * 1.10, phase < 0 ? phase + 6.2831853 : phase, style[4] ? 1.6 : 4.6);
  }
  chunkShared.uLightN.value = n;
}


// worldRev bumps whenever chunk geometry changes (meshing, unloading): render caches (shadow map, mirrors, occlusion) key on it
let worldRev = 0;
const mirrorChunks = new Set();   // chunks whose mesh holds mirror faces
function disposeMeshes(c) {
  for (const m of [c.mesh, c.wmesh]) if (m) { scene.remove(m); m.geometry.dispose(); }
  if (c.occ) { for (const r of c.occ) if (r) renderer.release(r); c.occ = null; }
  c.mesh = c.wmesh = null; c.mirrors = null; mirrorChunks.delete(c); worldRev++;
}
const WARM_OF = { desert: 1, beach: 0.55, plains: 0.25, mountain: -0.2, forest: -0.05, snow: -1, ocean: 0.1, frozen_ocean: -1 };
function makeGeo(p, u, l, i, m, va) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(l, 3));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(m, 1));
  g.setAttribute('aVar', new THREE.Float32BufferAttribute(va, 3));
  g.setIndex(i);
  g.computeBoundingSphere();
  return g;
}

// Reusable scratch for meshing: a padded 18x18 block volume around the chunk (y from -2) and a 22x22 padded heightmap.
// The meshing loop itself lives in js/meshcore.js (shared with the off-thread worker js/meshworker.js).
let meshVol = new Uint16Array(18 * 18 * (CH + 5));   // block ids go past 255 (round 8)
const meshHM = new Int16Array(22 * 22);
const meshNbs = new Array(9);   // reusable 3x3 chunk-neighbourhood scratch (never retained past meshGather)
// BufferGeometry from one exported layer of meshCore (exact-size arrays)
function mbGeometry(e) {
  const g = new THREE.BufferGeometry(), nv = e.nv;
  g.setAttribute('position', new THREE.BufferAttribute(e.p, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(e.u, 2));
  g.setAttribute('aLight', new THREE.BufferAttribute(e.l, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(e.m, 1));
  g.setAttribute('aVar', new THREE.BufferAttribute(e.v, 3));
  if (e.r) g.setAttribute('aRep', new THREE.BufferAttribute(e.r, 2));   // greedy-merged faces: texture repeat coords
  g.setIndex(new THREE.BufferAttribute(e.i, 1));
  const P = e.p; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0, n = nv * 3; i < n; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2);
  // chunk meshes use a one-entry material array so CULL can draw only the visible 16-high sections (geometry groups)
  g.addGroup(0, e.ni, 0); g.userData.full = g.groups; g.userData.vis = [];
  return g;
}

// ---- per-section visibility graph (Minecraft-style "advanced OpenGL" cave culling) ----
// For each 16x16x16 section: which of its 6 faces are connected through non-opaque blocks. vis[s*6+a] = bitmask of faces reachable from face a.
const VIS_SEEN = new Uint8Array(4096), VIS_Q = new Uint16Array(4096);
function computeVis(c) {
  const d = c.d, vis = c.vis || (c.vis = new Uint8Array(NSEC * 6));
  for (let s = 0; s < NSEC; s++) {
    const o = s * 6, base = s * 4096;
    if (s * 16 > c.maxY) { vis.fill(63, o, o + 6); continue; }
    let nOcc = 0;
    for (let i = 0; i < 4096; i++) nOcc += OCC_OF[d[base + i]];
    if (!nOcc) { vis.fill(63, o, o + 6); continue; }
    vis.fill(0, o, o + 6);
    if (nOcc === 4096) continue;
    VIS_SEEN.fill(0);
    for (let i = 0; i < 4096; i++) {
      if (VIS_SEEN[i] || OCC_OF[d[base + i]]) continue;
      let h = 0, t = 0, faces = 0; VIS_Q[t++] = i; VIS_SEEN[i] = 1;
      while (h < t) {
        const j = VIS_Q[h++], x = j & 15, z = (j >> 4) & 15, y = j >> 8;
        if (x === 0) faces |= 1; else if (!VIS_SEEN[j - 1] && !OCC_OF[d[base + j - 1]]) { VIS_SEEN[j - 1] = 1; VIS_Q[t++] = j - 1; }
        if (x === 15) faces |= 2; else if (!VIS_SEEN[j + 1] && !OCC_OF[d[base + j + 1]]) { VIS_SEEN[j + 1] = 1; VIS_Q[t++] = j + 1; }
        if (y === 0) faces |= 4; else if (!VIS_SEEN[j - 256] && !OCC_OF[d[base + j - 256]]) { VIS_SEEN[j - 256] = 1; VIS_Q[t++] = j - 256; }
        if (y === 15) faces |= 8; else if (!VIS_SEEN[j + 256] && !OCC_OF[d[base + j + 256]]) { VIS_SEEN[j + 256] = 1; VIS_Q[t++] = j + 256; }
        if (z === 0) faces |= 16; else if (!VIS_SEEN[j - 16] && !OCC_OF[d[base + j - 16]]) { VIS_SEEN[j - 16] = 1; VIS_Q[t++] = j - 16; }
        if (z === 15) faces |= 32; else if (!VIS_SEEN[j + 16] && !OCC_OF[d[base + j + 16]]) { VIS_SEEN[j + 16] = 1; VIS_Q[t++] = j + 16; }
      }
      if (faces) for (let f = 0; f < 6; f++) if (faces >> f & 1) vis[o + f] |= faces;
    }
  }
}
// The tight box around each section's own geometry (solid and water). The renderer tests these boxes against the depth
// buffer, so a section with blocks in front of all of it is skipped even when open air leads to it.
function sectionBoxes(c) {
  c.occ = new Array(NSEC);
  for (let s = 0; s < NSEC; s++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const m of [c.mesh, c.wmesh]) {
      if (!m) continue;
      const P = m.geometry.attributes.position.array, I = m.geometry.index.array, sec = m.userData.sec;
      for (let k = sec[s], end = sec[s + 1]; k < end; k++) {
        const v = I[k] * 3, x = P[v], y = P[v + 1], z = P[v + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
    }
    // the margin covers swaying plants and waves, which move vertices in the shader
    if (x1 >= x0) c.occ[s] = renderer.region((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 + 0.3, (y1 - y0) / 2 + 0.3, (z1 - z0) / 2 + 0.3);
  }
}
// ---- chunk meshing: gather (main thread) -> meshCore (main thread, or the worker) -> finalize (main thread) ----
function meshGather(c, lod, own) {
  const bx = c.cx * CS, bz = c.cz * CS, maxY = c.maxY;
  // per-column landscape variation + biome warmth (surface() once per column, smoothed over a 3-column cross); terrain never changes, so cached per chunk
  if (!c.warm && currentDim) { c.warm = new Float32Array(CS * CS); c.vari = new Float32Array(CS * CS); c.swamp = new Float32Array(CS * CS); }   // no biome tints outside the overworld
  if (!c.warm) {
    const warm = new Float32Array(CS * CS), vari = new Float32Array(CS * CS), W = new Float32Array((CS + 2) * (CS + 2)), SW = new Float32Array((CS + 2) * (CS + 2)), swamp = new Float32Array(CS * CS);
    for (let z = -1; z <= CS; z++) for (let x = -1; x <= CS; x++) { const sb = surface(bx + x, bz + z).b, k = (z + 1) * (CS + 2) + x + 1; W[k] = WARM_OF[sb] ?? 0; SW[k] = sb === 'swamp' ? 1 : 0; }
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const i = (z + 1) * (CS + 2) + x + 1, wx = bx + x, wz = bz + z;
      warm[z * CS + x] = (W[i] * 2 + W[i - 1] + W[i + 1] + W[i - CS - 2] + W[i + CS + 2]) / 6;
      swamp[z * CS + x] = (SW[i] * 2 + SW[i - 1] + SW[i + 1] + SW[i - CS - 2] + SW[i + CS + 2]) / 6;
      vari[z * CS + x] = (noise2(wx / 23, wz / 23, 7771) * 0.7 + noise2(wx / 6, wz / 6, 7772) * 0.3) * 2 - 1;
    }
    c.warm = warm; c.vari = vari; c.swamp = swamp;
  }
  // gather the 3x3 chunk neighbourhood once: padded block volume and padded heightmap (no per-lookup getBlock/skyAt)
  const nbs = meshNbs; for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) nbs[(oz + 1) * 3 + ox + 1] = ox || oz ? chunks.get(ck(c.cx + ox, c.cz + oz)) : c;
  const VW = 18, VL = VW * VW, nvol = VL * (maxY + 5), yTop = Math.min(CH - 1, maxY + 2);
  let vol;
  if (own) vol = new Uint16Array(nvol);
  else { if (meshVol.length < nvol) meshVol = new Uint16Array(nvol); vol = meshVol; vol.fill(0, 2 * VL, nvol); }
  vol.fill(BL.bedrock, 0, 2 * VL);                                            // y < 0 reads as bedrock, like getBlock
  for (let lz = -1; lz <= CS; lz++) for (let lx = -1; lx <= CS; lx++) {
    const cc = nbs[((lz < 0 ? -1 : lz >= CS ? 1 : 0) + 1) * 3 + (lx < 0 ? -1 : lx >= CS ? 1 : 0) + 1]; if (!cc) continue;
    const cd = cc.d, src = (lz & 15) * CS + (lx & 15), dst = (lz + 1) * VW + lx + 1;
    for (let y = 0; y <= yTop; y++) vol[(y + 2) * VL + dst] = cd[y * 256 + src];
  }
  const HW = 22, hm = own ? new Int16Array(HW * HW) : meshHM;
  for (let lz = -3; lz < CS + 3; lz++) for (let lx = -3; lx < CS + 3; lx++) {
    const cc = nbs[((lz < 0 ? -1 : lz >= CS ? 1 : 0) + 1) * 3 + (lx < 0 ? -1 : lx >= CS ? 1 : 0) + 1];
    hm[(lz + 3) * HW + lx + 3] = cc ? cc.hm[(lz & 15) * CS + (lx & 15)] : -2;   // missing chunk => open sky (like skyAt)
  }
  return { vol, hm, maxY, bx, bz, warm: c.warm, vari: c.vari, swamp: c.swamp, lights: nearbyLights(c.cx, c.cz),
    ao: !!S.ao, fancy: !!S.fancyLeaves, greedy: !!S.greedyMesh, lod: !!lod, mirId: BL.mirror };
}
function meshFinalize(c, r) {
  disposeMeshes(c);
  // chunk geometry is baked in world space and the mesh sits at the origin: skip per-frame matrix updates for every chunk
  if (r.o) { c.mesh = new THREE.Mesh(mbGeometry(r.o), [r.o.r ? matOpaqueG : matOpaque]); c.mesh.matrixAutoUpdate = false; c.mesh.userData.greedy = !!r.o.r; c.mesh.layers.set(1); c.mesh.userData.sec = r.secA; scene.add(c.mesh); }
  if (r.w) { c.wmesh = new THREE.Mesh(mbGeometry(r.w), [matWater]); c.wmesh.matrixAutoUpdate = false; c.wmesh.renderOrder = 1; c.wmesh.layers.set(2); c.wmesh.userData.sec = r.secW; scene.add(c.wmesh); }
  if (r.mirrors.length) { c.mirrors = r.mirrors; mirrorChunks.add(c); }
  computeVis(c);
  sectionBoxes(c);
  if (typeof CULL !== 'undefined') CULL.markFresh(c);
  c.meshed = true;
}
// synchronous mesh (title panorama, or when the worker is off / broken). lod: undefined = keep the chunk's current level
function buildMesh(c, lod) {
  if (lod === undefined) lod = !!c.lod;
  c.meshSeq = (c.meshSeq | 0) + 1; c.pendingSeq = 0; c.lod = lod;   // invalidates any in-flight worker result for this chunk
  meshFinalize(c, meshCore(meshGather(c, lod, false)));
  c.dirty = false;
}
// block-edit remesh: keep the current mesh on screen and let the worker build the new one (arrives a frame later), so a
// break/place never stalls the frame for a full mesh. With the worker off or broken the build stays synchronous; when its
// queue is full the chunk is left dirty for the streaming queue, so a burst of edits never falls back to a stall either.
function buildMeshSoon(c, lod) {
  if (lod === undefined) lod = !!c.lod;
  if (S.meshWorker && MESHW.ok) {
    if (MESHW.submit(c, lod)) return true;
    if (!MESHW.ok) { buildMesh(c, lod); return false; }   // the worker just failed: keep this edit synchronous
    // queue full: invalidate any older job for this chunk, then stream it as soon as a slot frees (no frame stall)
    c.meshSeq = (c.meshSeq | 0) + 1; c.pendingSeq = 0; c.dirty = true;
    return false;
  }
  buildMesh(c, lod);
  return false;
}
// Options > Graphics > Optimizations "Off-thread chunk meshing": streaming chunks are meshed in a Web Worker
const MESHW = (() => {
  let w = null, broken = false, inflight = 0, seq = 0;
  const jobs = new Map();
  function fail(msg) {
    console.warn('BlockCraft: mesh worker unavailable, meshing on the main thread.', msg);
    broken = true; try { if (w) w.terminate(); } catch (e) {} w = null;
    for (const j of jobs.values()) { j.c.pendingSeq = 0; j.c.dirty = true; }
    jobs.clear(); inflight = 0;
  }
  function start() {
    if (w) return true; if (broken) return false;
    try {
      w = new Worker('js/meshworker.js?v=20261207u');
      w.onmessage = e => {
        const m = e.data;
        if (m.type === 'err') { fail(m.msg); return; }
        if (m.type !== 'done') return;
        const j = jobs.get(m.id); if (!j) return;
        jobs.delete(m.id); inflight--;
        const c = j.c; if (c.pendingSeq === j.seq) c.pendingSeq = 0;
        if (chunks.get(ck(c.cx, c.cz)) !== c || c.meshSeq !== j.seq) return;   // edited, re-meshed or unloaded meanwhile
        c.lod = j.lod; meshFinalize(c, m.r);
      };
      w.onerror = e => { try { e.preventDefault(); } catch (er) {} fail(e.message || 'worker error'); };
      w.postMessage({ type: 'init', TILE, ATLAS_N, CS, CH, nB: B.length });
    } catch (e) { fail(e); }
    return !!w;
  }
  function submit(c, lod) {
    if (inflight >= 6 || !start()) return false;
    let inp;
    try { inp = meshGather(c, lod, true); } catch (e) { fail(e); return false; }
    const id = ++seq;
    c.meshSeq = (c.meshSeq | 0) + 1; c.pendingSeq = c.meshSeq; c.dirty = false;
    jobs.set(id, { c, seq: c.meshSeq, lod: !!lod }); inflight++;
    w.postMessage({ type: 'mesh', id, inp }, [inp.vol.buffer, inp.hm.buffer]);
    return true;
  }
  return { submit, get ok() { return !broken; }, get busy() { return inflight; } };
})();

// small standalone geometry for one block (held item, dropped items)
function blockGeometry(id, size = 1) {
  const b = B[id], p = [], u = [], col = [], idx = [];
  for (const f of FACES) {
    const base = p.length / 3, [tu, tv] = tileUV(faceTile(b, f));
    for (const cc of f.c) {
      p.push((cc[0] - 0.5) * size, (cc[1] - 0.5) * size, (cc[2] - 0.5) * size);
      u.push(tu + (cc[3] * 0.996 + 0.002) / ATLAS_N, tv + (cc[4] * 0.996 + 0.002) / ATLAS_N);
      col.push(f.s, f.s, f.s);
    }
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
// item-form boxes of a shape block (fences show two arms, like the inventory icon)
function itemBoxes(id) { const d = B[id]; return d.conn ? d.rm[3] : d.boxes; }
// small standalone geometry for a box-shape block (held item, dropped items), centred like blockGeometry
function shapeGeometry(id, size = 1) {
  const b = B[id], p = [], u = [], col = [], idx = [];
  for (const bb of itemBoxes(id)) for (let fi = 0; fi < 6; fi++) {
    const f = FACES[fi], base = p.length / 3, [tu, tv] = tileUV(faceTile(b, f));
    for (const cc of f.c) {
      const lx = cc[0] ? bb[3] : bb[0], ly = cc[1] ? bb[4] : bb[1], lz = cc[2] ? bb[5] : bb[2];
      const [fu, fv] = fi === 0 ? [lz, ly] : fi === 1 ? [1 - lz, ly] : fi === 2 ? [lx, 1 - lz] : fi === 3 ? [1 - lx, lz] : fi === 4 ? [1 - lx, ly] : [lx, ly];
      p.push((lx - 0.5) * size, (ly - 0.5) * size, (lz - 0.5) * size);
      u.push(tu + (fu * 0.996 + 0.002) / ATLAS_N, tv + (fv * 0.996 + 0.002) / ATLAS_N);
      col.push(f.s, f.s, f.s);
    }
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
function spriteGeometry(tl, size = 1) {
  const g = new THREE.PlaneGeometry(size, size), [tu, tv] = tileUV(tl), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, tu + (uv.getX(i) * 0.996 + 0.002) / ATLAS_N, tv + (uv.getY(i) * 0.996 + 0.002) / ATLAS_N);
  return g;
}
// Minecraft-style extruded item: front/back quads carry the sprite, and every opaque pixel that borders a
// transparent one gets a 1-pixel side face coloured from that edge pixel. Thickness = 1 pixel (size / 16).
function extrudedGeometry(tl, size = 1) {
  const tx = tileX(tl), ty = tileY(tl), px = ac.getImageData(tx, ty, 16, 16).data;
  const op = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && px[(y * 16 + x) * 4 + 3] >= 128;
  const [tu, tv] = tileUV(tl), k = size / 16, hz = k / 2;
  const P = [], N = [], U = [], C = [], I = [];
  const X = x => (x / 16 - 0.5) * size, Y = y => (0.5 - y / 16) * size;
  const quad = (vs, n, uvs, shade) => {
    const b = P.length / 3, [a, bb, c] = vs;
    const e1 = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (let j = 0; j < 4; j++) { P.push(...vs[j]); N.push(...n); U.push(...uvs[j]); C.push(shade, shade, shade); }
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    else I.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  let x0 = 16, y0 = 16, x1 = -1, y1 = -1;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (op(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return spriteGeometry(tl, size);
  x1++; y1++;
  const e = 0.01, fu = x => tu + (x + (x === x0 ? e : x === x1 ? -e : 0)) / ATLAS_PX, fv = y => tv + (16 - y - (y === y0 ? e : y === y1 ? -e : 0)) / ATLAS_PX;
  const fuv = [[fu(x0), fv(y0)], [fu(x1), fv(y0)], [fu(x1), fv(y1)], [fu(x0), fv(y1)]];
  for (const [z, s, sh] of [[hz, 1, 1], [-hz, -1, 0.86]])
    quad([[X(x0), Y(y0), z], [X(x1), Y(y0), z], [X(x1), Y(y1), z], [X(x0), Y(y1), z]], [0, 0, s], fuv, sh);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!op(x, y)) continue;
    const uv = [tu + (x + 0.5) / ATLAS_PX, tv + (15.5 - y) / ATLAS_PX], uvs = [uv, uv, uv, uv];
    const xa = X(x), xb = X(x + 1), ya = Y(y), yb = Y(y + 1);
    if (!op(x, y - 1)) quad([[xa, ya, hz], [xb, ya, hz], [xb, ya, -hz], [xa, ya, -hz]], [0, 1, 0], uvs, 1);
    if (!op(x, y + 1)) quad([[xa, yb, hz], [xb, yb, hz], [xb, yb, -hz], [xa, yb, -hz]], [0, -1, 0], uvs, 0.6);
    if (!op(x - 1, y)) quad([[xa, ya, hz], [xa, yb, hz], [xa, yb, -hz], [xa, ya, -hz]], [-1, 0, 0], uvs, 0.76);
    if (!op(x + 1, y)) quad([[xb, ya, hz], [xb, yb, hz], [xb, yb, -hz], [xb, ya, -hz]], [1, 0, 0], uvs, 0.76);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}
// cached per item id + size; flat = sprite item (extruded), otherwise a small block cube
const ITEM_GEO = new Map();
function itemGeometry(id, size) {
  const key = id + '|' + size;
  let r = ITEM_GEO.get(key); if (r) return r;
  const d = itemDef(id);
  if (isBlockId(id) && d.shape === 'cube') { const g = blockGeometry(id, size); g.computeVertexNormals(); r = { geo: g, flat: false }; }
  else if (isBlockId(id) && d.shape === 'box' && !d.icon && d.conn !== 3) { const g = shapeGeometry(id, size); g.computeVertexNormals(); r = { geo: g, flat: false }; }
  else r = { geo: extrudedGeometry(isBlockId(id) ? (d.icon ? TILE[d.icon] : d.t[1]) : d.tile, size * 1.6), flat: true };
  r.geo.userData.shared = true;
  ITEM_GEO.set(key, r); return r;
}
// is this item drawn as a flat extruded sprite (tools, plants, doors, ladders, lanterns, panes) rather than a 3D block model?
const itemIsFlat = id => itemGeometry(id, 0.2).flat;
const itemMatCube = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5 });
const itemMatFlat = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5 });

// ================= RENDER CULLING =================
// "If I can't see it, it doesn't render - it just stays cached": every frame, chunk sections (16-high slices of a chunk mesh,
// drawn as geometry groups) are drawn only if a flood fill through the per-section visibility graph reaches them from the
// camera's section (Minecraft's cave culling: never step back against a direction already taken) AND their box is in the view
// frustum. Hidden sections keep their GPU buffers; nothing is rebuilt. Shadow / mirror passes temporarily use the full mesh.
const RSTATS = { calls: 0, tris: 0, meshes: 0, secTotal: 0, secDrawn: 0, secOcc: 0, secFrustum: 0, hidden: 0, waterVis: false,
  shadow: '-', shadowR: 0, shadowC: 0, mirPlanes: 0, mirR: 0, mirC: 0, mirState: '-', planar: '-', mobAnim: 0, mobSkip: 0 };
const CULL = (() => {
  const OPP = [1, 0, 3, 2, 5, 4], DX = [-1, 1, 0, 0, 0, 0], DY = [0, 0, -1, 1, 0, 0], DZ = [0, 0, 0, 0, -1, 1];
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), sph = new THREE.Sphere();
  let stamp = 0, lastKey = '', floodOk = false, isFull = true, have = false, lastFlood = 0;
  let uSet = false, uRev = -1, uRd = -1, uOcc = true, uFar = false, uKey = '', uSeen = -1;
  const regions = [], shown = new Uint8Array(NSEC);   // shown: 0 culled, 1 draw, 2 behind blocks
  // Coarse camera pose: idle head-bob moves the eye by a few thousandths of a block, which cannot change which chunk
  // sections are visible (the section boxes test with a 0.6-block margin). Quantising keeps the cached visible set valid
  // while a player stands still or aims, and any real movement changes it.
  const poseKey = cam => { const e = cam.matrixWorld.elements, q = Math.round; return q(e[12] * 64) + ',' + q(e[13] * 64) + ',' + q(e[14] * 64) + ',' + q(e[8] * 512) + ',' + q(e[9] * 512) + ',' + q(e[10] * 512) + ',' + q(e[4] * 512) + ',' + q(e[5] * 512) + ',' + q(e[6] * 512) + ',' + q(cam.fov * 8) + ',' + q(cam.aspect * 64); };
  let qx = new Int32Array(4096), qz = new Int32Array(4096), qy = new Uint8Array(4096), qe = new Uint8Array(4096), qd = new Uint8Array(4096);
  const grow = () => { const g = a => { const b = new a.constructor(a.length * 2); b.set(a); return b; }; qx = g(qx); qz = g(qz); qy = g(qy); qe = g(qe); qd = g(qd); };
  function flood(cp) {
    const sx = Math.floor(cp.x / CS), sz = Math.floor(cp.z / CS), sy = Math.max(0, Math.min(NSEC - 1, Math.floor(cp.y / 16)));
    const c0 = chunks.get(ck(sx, sz)); if (!c0) return false;
    stamp++;
    const R = (S.rd || 6) + 2, R2 = R * R;
    (c0.secSeen ||= new Uint32Array(NSEC))[sy] = stamp;
    let h = 0, t = 0; qx[0] = sx; qz[0] = sz; qy[0] = sy; qe[0] = 6; qd[0] = 0; t = 1;
    while (h < t) {
      const cx = qx[h], cz = qz[h], y = qy[h], e = qe[h], dirs = qd[h]; h++;
      const c = chunks.get(ck(cx, cz)), vis = c && c.meshed ? c.vis : null;   // unmeshed chunk: treat as open air
      for (let d = 0; d < 6; d++) {
        if (dirs & (1 << OPP[d])) continue;
        if (e !== 6 && vis && !(vis[y * 6 + e] & (1 << d))) continue;
        const nx = cx + DX[d], ny = y + DY[d], nz = cz + DZ[d];
        if (ny < 0 || ny >= NSEC) continue;
        const ex = nx - sx, ez = nz - sz; if (ex * ex + ez * ez > R2) continue;
        const nc = chunks.get(ck(nx, nz)); if (!nc) continue;
        const ss = nc.secSeen ||= new Uint32Array(NSEC);
        if (ss[ny] === stamp) continue; ss[ny] = stamp;
        if (t >= qx.length) grow();
        qx[t] = nx; qz[t] = nz; qy[t] = ny; qe[t] = OPP[d]; qd[t] = dirs | (1 << d); t++;
      }
    }
    return true;
  }
  function update(cam) {
    cam.updateMatrixWorld();
    // static-camera fast path: the visible set depends only on the camera, the world revision and these options, so an
    // unchanged frame (standing still, aiming, building) reuses the section spans computed last frame instead of walking
    // every loaded chunk and section again. Any mesh change bumps worldRev and recomputes.
    const occ = S.occlusionCulling ?? true, rdNow = S.rd || 6, farNow = chunkShared.uMode.value > 0.5, pk = poseKey(cam), nowMs = performance.now();
    // the depth test applies to this view only; shadows and mirrors always get the whole world
    renderer.occlusionCamera = occ ? cam : null;
    renderer.occlusionScene = scene;
    renderer.occlusionRegions = regions;
    const answers = renderer.occlusionStats.changes;
    if (uSet && occ === uOcc && rdNow === uRd && farNow === uFar && worldRev === uRev && pk === uKey && answers === uSeen && (!occ || nowMs - lastFlood <= 250)) return;
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm); have = true;
    const cp = cam.position;
    if (occ) {
      // The flood is refreshed at 4 Hz, invalidated immediately by a block edit (occRev) and by a world change. A chunk\r\n      // that meshes between refreshes is exposed by CULL.markFresh() until the next flood re-hides its unreachable sections.
      const key = Math.floor(cp.x / CS) + ',' + Math.floor(cp.y / 16) + ',' + Math.floor(cp.z / CS) + ',' + occRev + ',' + worldGen + ',' + S.rd;
      if (key !== lastKey || !floodOk || nowMs - lastFlood > 250) { floodOk = flood(cp); lastKey = key; lastFlood = nowMs; }
    }
    const useOcc = occ && floodOk;
    let total = 0, drawn = 0, so = 0, sf = 0, sd = 0, hidden = 0, meshes = 0, wv = false;
    regions.length = 0;
    const farOn = chunkShared.uMode.value > 0.5, cpx = cam.position.x, cpz = cam.position.z;
    for (const c of chunks.values()) {
      if (!c.mesh && !c.wmesh) continue;
      if (c.mesh) {   // distance shader variant: same geometry, cheaper material beyond 40 blocks (relief/spec are already faded there)
        const dx = c.cx * CS + 8 - cpx, dz = c.cz * CS + 8 - cpz;
        const far = farOn && dx * dx + dz * dz > 1600;
        const g = c.mesh.userData.greedy;
        const want = far ? (g ? matOpaqueGFar : matOpaqueFar) : (g ? matOpaqueG : matOpaque);
        if (c.mesh.material[0] !== want) c.mesh.material[0] = want;
      }
      const seen = c.secSeen, bx = c.cx * CS, bz = c.cz * CS;
      for (let s = 0; s < NSEC; s++) {
        const r = c.occ && c.occ[s]; if (!r) continue;
        total++;
        let v = 1;
        if (useOcc && (!seen || seen[s] !== stamp)) { v = 0; so++; }
        else {
          box.min.set(bx - 0.6, s * 16 - 0.6, bz - 0.6); box.max.set(bx + CS + 0.6, s * 16 + 16.6, bz + CS + 0.6);
          if (!frustum.intersectsBox(box)) { v = 0; sf++; }
        }
        if (!v || !occ) renderer.reveal(r);
        else { regions.push(r); if (r.hidden) { v = 2; sd++; } }
        shown[s] = v;
        if (v === 1) drawn++;
      }
      for (let k = 0; k < 2; k++) {
        const m = k ? c.wmesh : c.mesh; if (!m) continue;
        meshes++;
        const g = m.geometry, sec = m.userData.sec, vis = g.userData.vis, pool = g.userData.pool ||= [];
        vis.length = 0; let open = null, np = 0, behind = false;
        for (let s = 0; s < NSEC; s++) {
          const a = sec[s], b = sec[s + 1]; if (b <= a) continue;
          // a section behind blocks is never drawn along with its neighbours
          if (shown[s] === 2) { behind = true; open = null; continue; }
          // a small off-screen section right after a drawn one is cheaper to draw along than to split into another draw call
          if (!shown[s]) { if (open && b - a < 1536) open.count += b - a; else open = null; continue; }
          if (open && open.start + open.count === a) open.count += b - a;
          else { open = pool[np] || (pool[np] = { start: 0, count: 0, materialIndex: 0 }); np++; open.start = a; open.count = b - a; vis.push(open); }
        }
        if (vis.length > 1 && !behind) {   // draw calls cost more than a few hidden triangles: one span if the hidden gaps are small
          let sum = 0; for (const gr of vis) sum += gr.count;
          const first = vis[0], last = vis[vis.length - 1], span = last.start + last.count - first.start;
          if (span - sum < 6000 || span < sum * 1.6) { first.count = span; vis.length = 1; }
        }
        g.groups = vis; m.visible = vis.length > 0;
        if (!m.visible) hidden++; else if (k) wv = true;
      }
    }
    isFull = false;
    Object.assign(RSTATS, { meshes, secTotal: total, secDrawn: drawn, secOcc: so, secFrustum: sf, secBehind: sd, hidden, waterVis: wv });
    uRev = worldRev; uRd = rdNow; uOcc = occ; uFar = farNow; uKey = pk; uSeen = answers; uSet = true;
  }
  // full = true: whole meshes (shadow map, mirrors see things the main camera can't); false: back to this frame's visible set
  function use(full) {
    if (full === isFull) return;
    for (const c of chunks.values()) for (let k = 0; k < 2; k++) {
      const m = k ? c.wmesh : c.mesh; if (!m) continue;
      const g = m.geometry; g.groups = full ? g.userData.full : g.userData.vis; m.visible = full || g.groups.length > 0;
    }
    isFull = full;
  }
  // reflection cameras (planar water, mirrors): only the sections inside that camera's own frustum. The frustum comes from the
  // oblique projection, so its near plane IS the mirror / water plane: whatever it drops would have been clipped anyway
  // (same pixels as drawing the whole meshes), but the GPU no longer transforms the entire loaded world for every reflection.
  const rfr = new THREE.Frustum(), rpm = new THREE.Matrix4(), camSeen = new Map();
  function useCam(cam) {
    // Same camera pose and world revision as last time for this reflection camera: the section spans in userData.cam are
    // still valid. Re-applying them is cheap (no per-section frustum test); a mirror pass starts from the full-mesh state.
    const hit = camSeen.get(cam), ck2 = poseKey(cam);
    if (hit && hit.rev === worldRev && hit.key === ck2) {
      for (const c of chunks.values()) {
        const m0 = c.mesh, m1 = c.wmesh;
        if (m0) { const g = m0.geometry, out = g.userData.cam; if (out) { g.groups = out; m0.visible = out.length > 0; } }
        if (m1) { const g = m1.geometry, out = g.userData.cam; if (out) { g.groups = out; m1.visible = out.length > 0; } }
      }
      isFull = null; return;
    }
    rpm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); rfr.setFromProjectionMatrix(rpm);
    for (const c of chunks.values()) {
      const bx = c.cx * CS, bz = c.cz * CS;
      for (let k = 0; k < 2; k++) {
        const m = k ? c.wmesh : c.mesh; if (!m) continue;
        const g = m.geometry, sec = m.userData.sec, out = g.userData.cam ||= [], pool = g.userData.cpool ||= [];
        out.length = 0; let open = null, np = 0;
        for (let s = 0; s < NSEC; s++) {
          const a = sec[s], b = sec[s + 1]; if (b <= a) continue;
          box.min.set(bx - 0.6, s * 16 - 0.6, bz - 0.6); box.max.set(bx + CS + 0.6, s * 16 + 16.6, bz + CS + 0.6);
          if (!rfr.intersectsBox(box)) continue;
          if (open && open.start + open.count === a) open.count += b - a;
          else { open = pool[np] || (pool[np] = { start: 0, count: 0, materialIndex: 0 }); np++; open.start = a; open.count = b - a; out.push(open); }
        }
        g.groups = out; m.visible = out.length > 0;
      }
    }
    let e2 = camSeen.get(cam);
    if (!e2) { e2 = { key: '', rev: -1 }; camSeen.set(cam, e2); }
    e2.rev = worldRev; e2.key = ck2;
    isFull = null;   // neither state: the next use(true / false) re-applies
  }
  // is a sphere inside the main camera's view (last update)? used to skip animating off-screen mobs
  function sees(x, y, z, r) { if (!have) return true; sph.center.set(x, y, z); sph.radius = r; return frustum.intersectsSphere(sph); }
  // a chunk that just meshed becomes visible immediately (all sections) instead of waiting for the next flood tick;
  // the next flood (<= 250 ms) then hides whatever is unreachable, so the overdraw is short-lived
  function markFresh(c) { if (stamp) { const ss = c.secSeen || (c.secSeen = new Uint32Array(NSEC)); ss.fill(stamp); } }
  return { update, use, useCam, sees, markFresh };
})();

// ================= MIRRORS (+ planar water reflection) =================
// Coplanar mirror faces are grouped into one reflection plane per (face direction, plane coordinate). For each visible plane
// (closest first, capped) the scene is rendered from the camera mirrored through that plane, with an oblique near plane on the
// mirror so nothing behind it shows. Mirrors seen inside a mirror recurse (Options: bounces). The chunk shader picks the plane
// a mirror fragment lies on and samples its texture projectively. Results are cached while nothing in view changes.
const MIRROR = (() => {
  const planes = []; let planesRev = -1;
  const pool = [], cams = [];
  let poolKey = '', lastKey = '', age = 0, haveCache = false, topBinds = [], wantAvatar = false;
  let planarRT = null, planarOk = false, planarY = 0, planarTick = 0, planarValid = false;
  const planarPose = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, set: false };
  // a teleport / big turn must refresh the sea reflection immediately, even on a half-rate frame
  function planarJump(cam) {
    if (!planarPose.set) return true;
    const e = cam.matrixWorld.elements, dx = e[12] - planarPose.x, dy = e[13] - planarPose.y, dz = e[14] - planarPose.z;
    if (dx * dx + dy * dy + dz * dz > 16) return true;
    return e[8] * planarPose.fx + e[9] * planarPose.fy + e[10] * planarPose.fz < 0.985;
  }
  const planarCam = new THREE.PerspectiveCamera(); planarCam.userData.base = new THREE.Matrix4(); planarCam.userData.tex = new THREE.Matrix4();
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), tmpV = new THREE.Vector3(), baseM = new THREE.Matrix4();
  const _n = new THREE.Vector3(), _rp = new THREE.Vector3(), _cp = new THREE.Vector3(), _view = new THREE.Vector3(), _look = new THREE.Vector3(), _tgt = new THREE.Vector3();
  const _rot = new THREE.Matrix4(), _pl = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();
  const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const waterPlane = { key: 'water', n: new THREE.Vector3(0, 1, 0), d: 0, ctr: new THREE.Vector3() };
  function collect() {
    if (planesRev === worldRev) return; planesRev = worldRev;
    const map = new Map();
    for (const c of mirrorChunks) for (const f of c.mirrors || []) {
      let p = map.get(f.key);
      if (!p) { const d = FACES[f.fi].d; p = { key: f.key, n: new THREE.Vector3(d[0], d[1], d[2]), d: f.d, box: new THREE.Box3(new THREE.Vector3(f.x0, f.y0, f.z0), new THREE.Vector3(f.x1, f.y1, f.z1)), ctr: new THREE.Vector3() }; map.set(f.key, p); }
      else { p.box.expandByPoint(tmpV.set(f.x0, f.y0, f.z0)); p.box.expandByPoint(tmpV.set(f.x1, f.y1, f.z1)); }
    }
    planes.length = 0; for (const p of map.values()) { p.box.getCenter(p.ctr); planes.push(p); }
  }
  function visible(cam, exclude, cap) {
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    const cp = _cp.setFromMatrixPosition(cam.matrixWorld), out = [];
    for (const p of planes) {
      if (p === exclude || p.n.dot(cp) + p.d < 0.02) continue;          // our own plane / camera behind the glass
      const dist = p.box.distanceToPoint(cp); if (dist > 96) continue;
      if (!frustum.intersectsBox(p.box)) continue;
      out.push({ p, dist });
    }
    out.sort((a, b) => a.dist - b.dist); if (out.length > cap) out.length = cap;
    return out;
  }
  // camera reflected through plane p (a proper right-handed camera, like three's Reflector), oblique near plane = the mirror
  function setupVirtual(cam, base, p, vc) {
    _n.copy(p.n); _rp.copy(p.ctr);
    _cp.setFromMatrixPosition(cam.matrixWorld);
    _view.subVectors(_rp, _cp).reflect(_n).negate().add(_rp);
    _rot.extractRotation(cam.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_cp);
    _tgt.subVectors(_rp, _look).reflect(_n).negate().add(_rp);
    vc.position.copy(_view); vc.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n); vc.lookAt(_tgt);
    vc.near = cam.near; vc.far = cam.far; vc.fov = cam.fov; vc.aspect = cam.aspect; vc.updateMatrixWorld();
    // keep fov/aspect in sync with the copied projection: CULL.useCam's pose key reads them
    vc.userData.base.copy(base); vc.projectionMatrix.copy(base);
    vc.userData.tex.copy(BIAS).multiply(base).multiply(vc.matrixWorldInverse);
    _pl.setFromNormalAndCoplanarPoint(_n, _rp).applyMatrix4(vc.matrixWorldInverse);
    _clip.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    const e = vc.projectionMatrix.elements;
    _q.x = (Math.sign(_clip.x) + e[8]) / e[0]; _q.y = (Math.sign(_clip.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14];
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1 - 0.0004; e[14] = _clip.w;
    vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
  }
  function bind(binds) {
    const U = chunkShared; U.uMirN.value = binds.length;
    for (let i = 0; i < 4; i++) {
      const b = binds[i]; U['uMirTex' + i].value = b ? b.rt.texture : blackTex;
      if (b) { U.uMirPlane.value[i].set(b.p.n.x, b.p.n.y, b.p.n.z, b.p.d); U.uMirMat.value[i].copy(b.tex); }
    }
  }
  function getCam(level, i) {
    const L = cams[level] || (cams[level] = []);
    return L[i] || (L[i] = Object.assign(new THREE.PerspectiveCamera(), { userData: { base: new THREE.Matrix4(), tex: new THREE.Matrix4() } }));
  }
  function getRT(level, i, w, h, hdr) {
    const L = pool[level] || (pool[level] = []);
    if (!L[i]) L[i] = new THREE.WebGLRenderTarget(Math.max(8, w), Math.max(8, h), hdr ? { type: THREE.HalfFloatType } : {});
    return L[i];
  }
  function renderNode(cam, base, level, exclude, depth, cap, w, h, hdr) {
    const vis = visible(cam, exclude, level === 0 ? cap : Math.min(cap, 2)), binds = [];
    for (let i = 0; i < vis.length; i++) {
      const p = vis[i].p, vc = getCam(level, i);
      setupVirtual(cam, base, p, vc); vc.layers.enableAll();
      const kids = level + 1 < depth ? renderNode(vc, vc.userData.base, level + 1, p, depth, cap, w >> 1, h >> 1, hdr) : [];
      bind(kids);
      const rt = getRT(level, i, w, h, hdr);
      CULL.useCam(vc); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vc); RSTATS.mirR++;
      binds.push({ p, rt, tex: vc.userData.tex });
    }
    return binds;
  }
  // what in view moves: you, your held item / swing, mobs, other players, dropped items, particles
  function dynSig() {
    const P = player; let s = P.pos.x * 1.3 + P.pos.y * 2.7 + P.pos.z * 0.9 + P.yaw * 5 + P.pitch * 7 + (P.animWalk || 0) * 3 + (P.sneak ? 13 : 0);
    if (typeof handSwingP !== 'undefined') s += handSwingP * 11;
    if (typeof held === 'function') { const h = held(); s += (h ? h.id : 0) * 0.37; }
    if (typeof mobs !== 'undefined') for (const m of mobs) if (Math.abs(m.pos.x - P.pos.x) < 32 && Math.abs(m.pos.z - P.pos.z) < 32 && Math.abs(m.pos.y - P.pos.y) < 24) s += m.pos.x * 1.1 + m.pos.y * 1.7 + m.pos.z * 0.7 + m.yaw + (m.walk || 0) + (m.headYaw || 0) * 0.3 + (m.hurt || 0);
    if (typeof particles !== 'undefined') s += particles.length * 0.013;
    if (typeof droppedItems !== 'undefined') for (const e of droppedItems) s += e.mesh.position.y + e.mesh.rotation.y;
    return s.toFixed(3);
  }
  function setPlanar(on) {
    const W = matWater.uniforms;
    W.uPlanarOn.value = on ? 1 : 0;
    if (on) { W.tPlanar.value = planarRT.texture; W.uPlanarMat.value.copy(planarCam.userData.tex); W.uPlanarY.value = planarY; } else W.tPlanar.value = blackTex;
  }
  // shaderMode: true from FX.render (HDR targets, bounces); false from the fast renderer (LDR, one bounce, half resolution)
  function prepare(cam, shaderMode) {
    RSTATS.mirPlanes = 0; RSTATS.planar = '-';
    const on = S.mirrors ?? true;
    collect();
    const cp = cam.position, wy = SEA + 0.875;
    const wantPlanar = shaderMode && ((S.waterHQ ?? false) || (S.waterFancy ?? true)) && ((S.waterHQ ?? false) || (S.waterPlanar ?? false)) && !currentDim && RSTATS.waterVis && cp.y > wy + 0.05 && cp.y < wy + 90;
    if ((!on || !planes.length) && !wantPlanar) { bind([]); setPlanar(false); wantAvatar = false; RSTATS.mirState = on ? 'none' : 'off'; return; }
    const W = renderer.domElement.width, H = renderer.domElement.height;
    const res = Math.max(0.15, Math.min(1, S.mirrorRes ?? 0.6)) * (shaderMode ? 1 : 0.5), depth = shaderMode ? Math.max(1, Math.min(4, S.mirrorDepth ?? 2)) : 1;
    const cap = Math.max(1, Math.min(4, S.mirrorPlanes ?? 2)), w = Math.round(W * res), h = Math.round(H * res);
    const pk = w + 'x' + h + (shaderMode ? 'h' : 'l');
    if (pk !== poolKey) { for (const L of pool) for (const rt of L || []) rt && rt.dispose(); pool.length = 0; poolKey = pk; haveCache = false; planarRT?.dispose(); planarRT = null; planarValid = false; }
    const e = cam.matrixWorld.elements, pe = cam.projectionMatrix.elements;
    let key = worldRev + '|' + dynSig() + '|' + Math.round(time * 2400) + '|' + depth + cap + on + wantPlanar + '|' + pe[0].toFixed(4) + pe[5].toFixed(4);
    for (let i = 0; i < 16; i++) key += ',' + e[i].toFixed(3);
    if ((S.reflCache ?? true) && haveCache && key === lastKey && age < 30) {
      age++; RSTATS.mirC++; RSTATS.mirState = 'cached'; bind(topBinds); setPlanar(planarOk); RSTATS.mirPlanes = topBinds.length; return;
    }
    lastKey = key; age = 0;
    const prevT = renderer.getRenderTarget(), ac = renderer.autoClear, bg = scene.background;
    renderer.autoClear = true;
    CULL.use(true);
    const own = typeof avatar !== 'undefined' && avatar && avatar.shadowOnly ? avatar.g : null;   // see yourself in first person
    const tags = own ? own.children.filter(o => o.isSprite && o.visible) : [];                    // ...but not your own name tag
    if (own) { own.visible = true; for (const t of tags) t.visible = false; }
    const WU = matWater.uniforms; WU.uRefrOn.value = 0; setPlanar(false);
    baseM.copy(cam.projectionMatrix);
    planarOk = false;
    planarTick++;
    // Sea reflection at half rate: the reflection is a full second world render, and on a moving camera it only changes by
    // the frame's movement. Reusing the previous half-resolution target on alternate frames halves that pass while the
    // reflection lags one presented frame (measured 0.64 ms GPU at 1080p); water waves and fog hide it. Mirror planes are
    // unaffected. Planar water refreshes immediately after a teleport / cut (see the key above), so it never shows the old
    // location. S.reflHalfRate = false restores every-frame reflections.
    const planarHalf = (S.reflHalfRate ?? true) && planarValid && planarRT && (planarTick & 1) === 1 && !planarJump(cam);
    if (wantPlanar && !planarHalf) {
      planarY = wy; waterPlane.d = -wy; waterPlane.ctr.set(cp.x, wy, cp.z);
      setupVirtual(cam, baseM, waterPlane, planarCam); planarCam.layers.enableAll(); planarCam.layers.disable(2);
      if (!planarRT) planarRT = new THREE.WebGLRenderTarget(Math.max(8, W >> 1), Math.max(8, H >> 1), { type: THREE.HalfFloatType });
      bind([]);
      CULL.useCam(planarCam); renderer.setRenderTarget(planarRT); renderer.clear(); renderer.render(scene, planarCam); RSTATS.mirR++;
      planarOk = true; planarValid = true; RSTATS.planar = 'rendered';
      const pe2 = cam.matrixWorld.elements;
      planarPose.x = pe2[12]; planarPose.y = pe2[13]; planarPose.z = pe2[14]; planarPose.fx = pe2[8]; planarPose.fy = pe2[9]; planarPose.fz = pe2[10]; planarPose.set = true;
    } else if (wantPlanar) { planarOk = true; RSTATS.planar = 'cached'; }
    topBinds = on ? renderNode(cam, baseM, 0, null, depth, cap, w, h, shaderMode) : [];
    if (own) { own.visible = false; for (const t of tags) t.visible = true; }
    CULL.use(false);
    renderer.setRenderTarget(prevT); renderer.autoClear = ac; scene.background = bg;
    bind(topBinds); setPlanar(planarOk);
    wantAvatar = topBinds.length > 0; haveCache = true;
    RSTATS.mirPlanes = topBinds.length; RSTATS.mirState = 'rendered';
  }
  // a new / reloaded world invalidates the reflection targets and their cached keys
  function reset() { haveCache = false; lastKey = ''; planarValid = false; planarPose.set = false; }
  return { prepare, reset, bind, get wantAvatar() { return wantAvatar; }, get planes() { return planes; } };
})();
