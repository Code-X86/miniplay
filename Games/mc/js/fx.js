'use strict';
// "Shaders" render mode: sun/moon shadow map + HDR scene target + SSAO + mip-chain bloom + volumetric-ish god rays
// + atmospheric haze + auto exposure + ACES filmic tonemap/grade + FXAA.
const FX = (() => {
  let renderer, quadCam, shadowRT = null, shadowRes = 0, shadowReq = 0, size = '';
  let rtScene = null, rtLin = null, rtLDR = null, rtAO1 = null, rtAO2 = null, rtR1 = null, rtR2 = null;
  let rtCloud = null, cloudMaskOk = false;
  let rtSSR = null, rtRefr = null, rtGI1 = null, rtGI2 = null, rtDof = null, rtPost = null, rtClar1 = null, rtClar2 = null, rtStreak1 = null, rtStreak2 = null, probeRT = [], probeIdx = 0, probeFresh = true;
  const prevVP = new THREE.Matrix4(); let havePrev = false;
  let taaRT = [], taaIdx = 0, taaFresh = true;
  const projSave = new THREE.Matrix4(), projInvSave = new THREE.Matrix4(), jitM = new THREE.Matrix4();
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const GRADES = {
    natural:   { lo: [0.96, 0.99, 1.05], hi: [1.04, 1.0, 0.95], sat: 1.15, con: 0.2, lift: 0.0 },
    warm:      { lo: [1.0, 0.98, 0.97], hi: [1.08, 1.0, 0.87], sat: 1.08, con: 0.14, lift: 0.003 },
    cinematic: { lo: [0.9, 1.0, 1.1], hi: [1.1, 1.0, 0.86], sat: 1.0, con: 0.24, lift: 0.006 },
    vivid:     { lo: [0.98, 1.0, 1.03], hi: [1.03, 1.0, 0.97], sat: 1.32, con: 0.2, lift: 0.0 },
    cool:      { lo: [0.93, 0.99, 1.1], hi: [0.98, 1.01, 1.04], sat: 1.05, con: 0.18, lift: 0.004 },
    faded:     { lo: [1.0, 0.99, 1.02], hi: [1.04, 1.01, 0.95], sat: 0.85, con: 0.06, lift: 0.03 },
    noir:      { lo: [1.0, 1.0, 1.0], hi: [1.0, 1.0, 1.0], sat: 0.0, con: 0.32, lift: 0.0 },
  };
  let openS = 1, bloomDown = [], bloomUp = [], lumRT = [], adaptRT = [], adaptIdx = 0, adaptFresh = true, lastT = 0, frame = 0;
  let expAge = 0, raysAge = 0;   // auto exposure 3-frame cadence, god rays 2-frame cadence (both are slow, smooth effects)
  const shadowCam = new THREE.OrthographicCamera(-64, 64, 64, -64, 1, 700);
  shadowCam.layers.set(1);
  const depthMat = new THREE.MeshDepthMaterial({ map: atlasTex, alphaTest: 0.5, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1.0, polygonOffsetUnits: 2.0 });
  const casterDepthMat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.0, polygonOffsetUnits: 2.0 });
  const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const passMats = [];   // every full-screen pass material, for the shader warm-up (main.js SHWARM)
  // the quad never moves and its default matrices are identity: no per-pass scene-graph matrix walk (~25 passes a frame)
  const quad = mat => { const s = new THREE.Scene(); s.autoUpdate = false; const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; s.add(m); passMats.push(mat); return s; };
  const mk = (uniforms, fs) => quad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false }));
  const U = s => s.children[0].material.uniforms;
  const HASH = `float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`;
  const LUMA = `const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);`;
  // View-space position from the depth buffer without a matrix multiply: the camera is a plain (TAA-jittered) perspective, so
  // view z is one divide (uLin = near + far, far - near, 2 near far) and x / y follow linearly from the NDC coordinates
  // (uPP = 1 / P00, 1 / P11, P02, P12 - the jitter lives in P02 / P12). Same values as uProjInv * ndc up to float rounding,
  // for a few ALU ops instead of 16 MADs + a divide on every tap of the screen-space effects below.
  const VPOS = `uniform vec3 uLin; uniform vec4 uPP;
float viewZ(float d){ return -uLin.z / (uLin.x - (d * 2.0 - 1.0) * uLin.y); }
vec3 vposZ(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0 + uPP.zw) * uPP.xy * -z, z); }
vec3 vpos(vec2 uv){ return vposZ(uv, viewZ(texture2D(tDepth, uv).r)); }`;
  // Reused effect buffers (half-rate SSAO / SSGI / volumetrics / bloom / clarity, 30 Hz god rays) were rendered for an
  // earlier camera. Each one carries the (jittered) view-projection it was made with; when that differs from this frame's,
  // the consumer looks it up where this pixel's surface was on screen back then instead of at the same screen position:
  // uR = VP(then) * VP(now)^-1, applied to this pixel's NDC + depth. A static camera keeps the plain lookup.
  const REPROJ = `vec4 rpClip(mat4 R, vec2 uv, float d){ return R * vec4(uv * 2.0 - 1.0, min(d, 0.99999) * 2.0 - 1.0, 1.0); }
// (-1 when that point was off screen back then: the caller keeps its plain tap there instead of smearing the border texel)
vec2 rpUV(vec4 c){ vec2 u = c.xy / c.w * 0.5 + 0.5; return c.w > 0.0 && u.x >= 0.0 && u.y >= 0.0 && u.x <= 1.0 && u.y <= 1.0 ? u : vec2(-1.0); }`;
  const VPU = () => ({ uLin: { value: new THREE.Vector3(1000.1, 999.9, 200) }, uPP: { value: new THREE.Vector4(1, 1, 0, 0) } });
  const setVP = (u, cam) => { const e = cam.projectionMatrix.elements; u.uLin.value.set(cam.near + cam.far, cam.far - cam.near, 2 * cam.near * cam.far); u.uPP.value.set(1 / e[0], 1 / e[5], e[8], e[9]); };

  // ---------- SSAO (half res), normals reconstructed from depth ----------
  const sAO = mk({ tDepth: { value: null }, uProj: { value: new THREE.Matrix4() },
    uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.7 }, uFrame: { value: 0 }, ...VPU() }, `
uniform sampler2D tDepth; uniform mat4 uProj; uniform vec2 uTexel; uniform float uRadius; uniform float uFrame;
varying vec2 vUv;
${HASH}
${VPOS}
void main(){
  float d = texture2D(tDepth, vUv).r;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0, 1000.0, 0.0, 1.0); return; }
  vec3 P = vpos(vUv);
  vec3 pr = vpos(vUv + vec2(uTexel.x, 0.0)), pl = vpos(vUv - vec2(uTexel.x, 0.0));
  vec3 pu = vpos(vUv + vec2(0.0, uTexel.y)), pd = vpos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
  vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
  vec3 cN = cross(dx, dy); vec3 N = dot(cN, cN) > 1e-12 ? normalize(cN) : vec3(0.0, 0.0, 1.0);
  vec3 T = normalize(abs(N.y) < 0.99 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0)));
  vec3 B = cross(N, T);
  float rnd = hash12(gl_FragCoord.xy + vec2(uFrame * 7.13, uFrame * 3.71)) * 6.2831853;
  float dist = -P.z;
  float bias = 0.02 + dist * 0.0015;
  float occ = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float ct = (fi + 0.5) / 8.0;
    float st = sqrt(1.0 - ct * ct);
    float a = fi * 2.39996 + rnd;
    vec3 v = vec3(cos(a) * st, sin(a) * st, ct);
    float sc = mix(0.15, 1.0, fract(fi * 0.618 + rnd * 0.159));
    sc *= sc;
    vec3 S = P + (T * v.x + B * v.y + N * v.z) * uRadius * sc;
    vec4 c = uProj * vec4(S, 1.0);
    vec2 suv = c.xy / c.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0) continue;
    float sz = viewZ(texture2D(tDepth, suv).r);
    float range = smoothstep(0.0, 1.0, uRadius / max(abs(P.z - sz), 1e-4));
    occ += (sz >= S.z + bias ? 1.0 : 0.0) * range;
  }
  float ao = 1.0 - occ / 8.0;
  ao = mix(ao, 1.0, smoothstep(40.0, 90.0, dist));
  gl_FragColor = vec4(ao, dist, 0.0, 1.0);
}`);
  // depth-aware separable blur; r = ao, g = linear depth
  const sAOBlur = mk({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec2 c0 = texture2D(tSrc, vUv).rg;
  float sum = c0.r, wsum = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture2D(tSrc, vUv + uDir * float(i)).rg;
    float w = exp(-abs(s.g - c0.g) / (0.03 * c0.g + 0.05)) * (1.0 - abs(float(i)) / 4.5);
    sum += s.r * w; wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, c0.g, 0.0, 1.0);
}`);

  // shared: view-space position + normal reconstruction (needs tDepth, uTexel and the VPU uniforms)
  const GEOM = `
${VPOS}
vec3 vnorm(vec2 uv, vec3 P){
  vec3 pr = vpos(uv + vec2(uTexel.x, 0.0)), pl = vpos(uv - vec2(uTexel.x, 0.0));
  vec3 pu = vpos(uv + vec2(0.0, uTexel.y)), pd = vpos(uv - vec2(0.0, uTexel.y));
  vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
  vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
  vec3 cN = cross(dx, dy); return dot(cN, cN) > 1e-12 ? normalize(cN) : vec3(0.0, 0.0, 1.0);
}
vec3 lin(vec2 uv){ return pow(max(texture2D(tScene, uv).rgb, 0.0), vec3(2.2)); }`;

  // ---------- screen-space reflections (half res): linear view-space march + binary refinement ----------
  const sSSR = mk({ tDepth: { value: null }, tScene: { value: null }, uProj: { value: new THREE.Matrix4() }, ...VPU(),
    uViewInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uWet: { value: 0 }, uWaterY: { value: 32.9 },
    uFrame: { value: 0 }, uTime: { value: 0 }, uWaveAmp: { value: 1 } }, `
uniform sampler2D tDepth; uniform sampler2D tScene; uniform mat4 uProj; uniform mat4 uViewInv;
uniform vec2 uTexel; uniform float uWet; uniform float uWaterY; uniform float uFrame; uniform float uTime; uniform float uWaveAmp;
varying vec2 vUv;
${HASH}
${GEOM}
vec2 proj(vec3 Q){ vec4 c = uProj * vec4(Q, 1.0); return c.xy / c.w * 0.5 + 0.5; }
void main(){
  gl_FragColor = vec4(0.0);
  float d = texture2D(tDepth, vUv).r;
  if (d >= 0.99999) return;
  vec3 P = vpos(vUv);
  vec3 N = vnorm(vUv, P);
  vec3 Nw = (uViewInv * vec4(N, 0.0)).xyz;
  float up = smoothstep(0.85, 0.97, Nw.y);
  if (up <= 0.0) return;
  vec3 wp = (uViewInv * vec4(P, 1.0)).xyz;
  vec3 col = lin(vUv);
  float blue = smoothstep(0.0, 0.08, col.b - max(col.r, col.g) * 0.85);
  float water = max(texture2D(tScene, vUv).a < 0.75 ? 1.0 : 0.0,   // alpha 0.5 = physically-based water surface
                    blue * (1.0 - smoothstep(0.5, 1.5, abs(wp.y - uWaterY))));
  vec3 V = normalize(P);
  float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0);
  float sa = texture2D(tScene, vUv).a;
  float puddle = sa >= 0.75 && sa < 0.995 ? clamp((1.0 - sa) / 0.2, 0.0, 1.0) : 0.0;   // terrain shader flags puddles via alpha 0.8..1
  float refl = up * max(max(water * mix(0.3, 1.0, F), puddle * mix(0.45, 1.0, F)), uWet * mix(0.05, 0.4, F));
  if (refl < 0.01) return;
  // gentle ripple on water normals
  if (water > 0.1) {
    vec2 rp = wp.xz;
    vec3 rw = vec3(sin(rp.x * 1.7 + uTime * 0.38 * 1.3) + sin(rp.y * 2.3 - uTime * 0.38 * 1.1), 0.0, cos(rp.y * 1.9 + uTime * 0.38 * 1.2) + cos(rp.x * 2.1 - uTime * 0.38 * 0.9)) * 0.012 * water * uWaveAmp;
    N = normalize(N + (vec4(rw, 0.0) * uViewInv).xyz);
  }
  vec3 R = normalize(reflect(V, N));
  float stepLen = max(0.25, -P.z * 0.03);
  vec3 Q = P + N * 0.05 + R * stepLen * hash12(gl_FragCoord.xy + uFrame * 5.3);
  vec3 prev = Q;
  bool hit = false;
  float fi = 0.0;
  for (int i = 0; i < 40; i++) {
    prev = Q;
    Q += R * stepLen;
    stepLen *= 1.1;
    fi = float(i);
    if (Q.z > -0.05) break;
    vec2 uv = proj(Q);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    if (texture2D(tDepth, uv).r >= 0.99999) continue;
    float dz = viewZ(texture2D(tDepth, uv).r) - Q.z;
    if (dz > 0.0 && dz < max(0.6, stepLen * 2.0)) { hit = true; break; }
  }
  if (!hit) return;
  vec3 a = prev, b = Q;
  for (int j = 0; j < 6; j++) {
    vec3 m = (a + b) * 0.5;
    if (viewZ(texture2D(tDepth, proj(m)).r) - m.z > 0.0) b = m; else a = m;
  }
  vec2 huv = proj(b);
  vec2 e = smoothstep(0.0, 0.08, huv) * smoothstep(0.0, 0.08, 1.0 - huv);
  float fade = e.x * e.y * (1.0 - fi / 40.0) * smoothstep(-0.05, 0.15, -R.z + 0.3);
  gl_FragColor = vec4(lin(huv), refl * fade);
}`);

  // ---------- water: snapshot of the opaque scene colour + linear view depth (a) for refraction ----------
  const sRefr = mk({ tScene: { value: null }, tDepth: { value: null }, ...VPU() }, `
uniform sampler2D tScene; uniform sampler2D tDepth; varying vec2 vUv;
${VPOS}
void main(){
  float d = texture2D(tDepth, vUv).r;
  gl_FragColor = vec4(texture2D(tScene, vUv).rgb, d >= 0.99999 ? 1000.0 : -viewZ(d));
}`);


  // ---------- SSGI lite (half res): one-bounce colour bleed from nearby visible surfaces ----------
  const sGI = mk({ tDepth: { value: null }, tScene: { value: null }, uProj: { value: new THREE.Matrix4() }, ...VPU(),
    uTexel: { value: new THREE.Vector2() }, uFrame: { value: 0 } }, `
uniform sampler2D tDepth; uniform sampler2D tScene; uniform mat4 uProj; uniform vec2 uTexel; uniform float uFrame;
varying vec2 vUv;
${HASH}
${GEOM}
void main(){
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  float d = texture2D(tDepth, vUv).r;
  if (d >= 0.99999) return;
  vec3 P = vpos(vUv);
  if (-P.z > 60.0) return;
  vec3 N = vnorm(vUv, P);
  vec3 T = normalize(abs(N.y) < 0.99 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0)));
  vec3 B = cross(N, T);
  float rnd = hash12(gl_FragCoord.xy + vec2(uFrame * 3.1, uFrame * 1.7)) * 6.2831853;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ct = sqrt((fi + 0.5) / 6.0);
    float st = sqrt(1.0 - ct * ct);
    float a = fi * 2.39996 + rnd;
    vec3 S = P + (T * cos(a) * st + B * sin(a) * st + N * ct) * mix(0.6, 2.2, fract(fi * 0.618 + rnd * 0.159));
    vec4 c = uProj * vec4(S, 1.0);
    vec2 suv = c.xy / c.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0) continue;
    float sd = texture2D(tDepth, suv).r;
    if (sd >= 0.99999) continue;
    vec3 Sp = vposZ(suv, viewZ(sd));
    vec3 dv = Sp - P; float l = length(dv);
    if (l < 0.05 || l > 3.0) continue;
    float cosT = max(dot(N, dv / l), 0.0);
    acc += lin(suv) * cosT * (1.0 - l / 3.0);
  }
  gl_FragColor = vec4(acc / 6.0 * (1.0 - smoothstep(30.0, 60.0, -P.z)), 1.0);
}`);

  // ---------- 1x1 probe: r = smoothed focus distance, g = smoothed sun visibility ----------
  const sProbe = mk({ tDepth: { value: null }, tPrev: { value: null }, ...VPU(), uSun: { value: new THREE.Vector2() },
    uSunOn: { value: 0 }, uRate: { value: 1 }, uAspect: { value: 1 } }, `
uniform sampler2D tDepth; uniform sampler2D tPrev; uniform vec2 uSun; uniform float uSunOn; uniform float uRate; uniform float uAspect;
varying vec2 vUv;
${VPOS}
float linz(vec2 uv){ return -viewZ(texture2D(tDepth, uv).r); }
void main(){
  float f = linz(vec2(0.5)) * 0.4 + (linz(vec2(0.51, 0.5)) + linz(vec2(0.49, 0.5)) + linz(vec2(0.5, 0.51)) + linz(vec2(0.5, 0.49))) * 0.15;
  f = clamp(f, 0.3, 400.0);
  float vis = 0.0;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 2.39996, r = 0.004 + 0.014 * sqrt((float(i) + 0.5) / 16.0);
    vec2 uv = uSun + vec2(cos(a) / uAspect, sin(a)) * r;
    if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0 && texture2D(tDepth, uv).r >= 0.99999) vis += 1.0 / 16.0;
  }
  vis *= uSunOn;
  vec2 prev = texture2D(tPrev, vec2(0.5)).rg;
  gl_FragColor = vec4(mix(prev.r, f, uRate), mix(prev.g, vis, min(1.0, uRate * 4.0)), 0.0, 1.0);
}`);

  // ---------- depth of field (half res bokeh-ish gather) ----------
  const COC = `float coc(float z, float f){ float r = z / max(f, 0.3); return max(1.0 - smoothstep(0.2, 0.55, r), smoothstep(2.5, 7.0, r)); }
${VPOS}
float linz(vec2 uv){ return -viewZ(texture2D(tDepth, uv).r); }
// aperture mask for the bokeh gather: 0 = circle, 1 = hexagon, 2 = star (slight scalloping)
float apW(vec2 p, float shape){
  float r = length(p); if (r < 1e-4) return 1.0;
  float a = atan(p.y, p.x);
  if (shape < 0.5) return smoothstep(1.02, 0.92, r);
  if (shape < 1.5) { float seg = mod(a + 0.5235988, 1.0471976) - 0.5235988; float bound = 0.8660254 / max(cos(seg), 0.2); return smoothstep(1.02, 0.92, r / bound); }
  return smoothstep(1.02, 0.92, r * (1.0 + 0.22 * cos(5.0 * a)));
}`;
  const sDof = mk({ tSrc: { value: null }, tDepth: { value: null }, tProbe: { value: null }, ...VPU(),
    uTexel: { value: new THREE.Vector2() }, uFocus: { value: 0 }, uBokeh: { value: 0 }, uBoost: { value: 1 } }, `
uniform sampler2D tSrc; uniform sampler2D tDepth; uniform sampler2D tProbe; uniform vec2 uTexel;
uniform float uFocus; uniform float uBokeh; uniform float uBoost;
varying vec2 vUv;
${COC}
void main(){
  float f = uFocus > 0.0 ? uFocus : texture2D(tProbe, vec2(0.5)).r;
  float c0 = coc(linz(vUv), f);
  vec3 sum = texture2D(tSrc, vUv).rgb * 0.05; float ws = 0.05;
  for (int i = 0; i < 24; i++) {
    float fi = float(i);
    float a = fi * 2.39996, r = sqrt((fi + 0.5) / 24.0);
    vec2 sp = vec2(cos(a), sin(a)) * r;
    vec2 uv = vUv + sp * 7.0 * uTexel;
    float cs = coc(linz(uv), f);
    // a sample contributes if its own blur reaches here; sharp background never bleeds over blurry foreground
    float w = smoothstep(r - 0.2, r, max(cs, c0 * 0.6)) * apW(sp, uBokeh);
    vec3 s = texture2D(tSrc, uv).rgb;
    w *= 1.0 + max(max(s.r, s.g), s.b) * 0.3 * uBoost; // bright bokeh emphasis
    sum += s * w; ws += w;
  }
  gl_FragColor = vec4(sum / ws, 1.0);
}`);

  // ---------- post: DoF composite + camera motion blur (full res) ----------
  const sPost = mk({ tSrc: { value: null }, tDof: { value: null }, tDepth: { value: null }, tProbe: { value: null },
    uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, ...VPU(),
    uDof: { value: 0 }, uMB: { value: 0 }, uFrame: { value: 0 }, uFocus: { value: 0 } }, `
uniform sampler2D tSrc; uniform sampler2D tDof; uniform sampler2D tDepth; uniform sampler2D tProbe;
uniform mat4 uProjInv; uniform mat4 uViewInv; uniform mat4 uPrevVP; uniform float uDof; uniform float uMB; uniform float uFrame; uniform float uFocus;
varying vec2 vUv;
${HASH}
${COC}
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb;
  if (uDof > 0.0) {
    float k = coc(linz(vUv), uFocus > 0.0 ? uFocus : texture2D(tProbe, vec2(0.5)).r) * uDof;
    c = mix(c, texture2D(tDof, vUv).rgb, clamp(k, 0.0, 1.0));
  }
  if (uMB > 0.0) {
    float d = min(texture2D(tDepth, vUv).r, 0.99999);
    vec4 p = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 wp = (uViewInv * vec4(p.xyz / p.w, 1.0)).xyz;
    vec4 pc = uPrevVP * vec4(wp, 1.0);
    if (pc.w > 0.0) {
      vec2 v = (vUv - (pc.xy / pc.w * 0.5 + 0.5)) * uMB;
      float l = length(v);
      if (l > 0.0008) {
        v *= min(l, 0.05) / l;
        float j = hash12(gl_FragCoord.xy + uFrame);
        vec3 acc = c;
        for (int i = 0; i < 8; i++) acc += texture2D(tSrc, vUv - v * ((float(i) + j) / 8.0 - 0.5)).rgb;
        c = acc / 9.0;
      }
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`);

  // ---------- combine: decode, apply AO, atmospheric haze -> linear HDR ----------
  const sComb = mk({ tScene: { value: null }, tDepth: { value: null }, tAO: { value: null }, uAO: { value: 1 },
    uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uLightDir: { value: new THREE.Vector3() },
    uHazeCol: { value: new THREE.Color() }, uHaze: { value: 0 }, uUnderwater: { value: 0 },
    tSSR: { value: null }, uSSR: { value: 0 }, tGI: { value: null }, uGI: { value: 0 }, uTime: { value: 0 },
    uFog: { value: 0 }, uFogY: { value: 64 }, uVol: { value: 0 }, uShadowOn: { value: 0 }, tShadow: { value: null },
    uShadowMat: { value: new THREE.Matrix4() }, uFrame: { value: 0 }, tVolT: { value: null }, uVolTex: { value: 0 },
    uProj: { value: new THREE.Matrix4() }, uViewMat: { value: new THREE.Matrix4() }, uCloudSh: { value: 0 }, uCover: { value: 0.4 },
    uDrift: { value: 0 }, uContact: { value: 0 }, uSkyHor: { value: new THREE.Color() }, uOpen: { value: 1 },
    uLin: { value: new THREE.Vector3(1000.1, 999.9, 200) }, uFogH: { value: 1 },
    uAOR: { value: new THREE.Matrix4() }, uGIR: { value: new THREE.Matrix4() }, uVolR: { value: new THREE.Matrix4() }, uStale: { value: new THREE.Vector3() } }, `
uniform mat4 uAOR; uniform mat4 uGIR; uniform mat4 uVolR; uniform vec3 uStale;
uniform vec3 uSkyHor; uniform float uOpen; uniform sampler2D tVolT; uniform float uVolTex;
uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tAO; uniform float uAO;
uniform mat4 uProjInv; uniform mat4 uViewInv; uniform vec3 uLightDir; uniform vec3 uHazeCol; uniform float uHaze; uniform float uUnderwater;
uniform sampler2D tSSR; uniform float uSSR; uniform sampler2D tGI; uniform float uGI; uniform float uTime;
uniform float uFog; uniform float uFogY; uniform float uVol; uniform float uShadowOn; uniform sampler2D tShadow; uniform mat4 uShadowMat; uniform float uFrame;
uniform mat4 uProj; uniform mat4 uViewMat; uniform float uCloudSh; uniform float uCover; uniform float uDrift; uniform float uContact;
uniform vec3 uLin; uniform float uFogH;
varying vec2 vUv;
${HASH}
${REPROJ}
// depth buffer -> view-space z (the projection is a plain perspective, so this is one divide without a matrix multiply)
float viewZ(float d){ return -uLin.z / (uLin.x - (d * 2.0 - 1.0) * uLin.y); }
float vnoise(vec2 x){
  vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Settings-level features are compiled in only when switched on (defines from combDefines(): VOLIN, CONTACT, CLOUDSH).
// A uniform branch skips the work but not its registers: the unused inline volumetric march alone held this full-res pass
// at ~0.59 ms (4K High) against ~0.38 ms without it - the longest code path sets the occupancy of every pixel.
#if CLOUDSH
// soft cloud-shadow density: project the point along the light onto the cloud layer and sample drifting fbm
float cloudShadow(vec3 wp){
  float t = (160.0 - wp.y) / max(uLightDir.y, 0.15);
  vec2 q = (wp.xz + uLightDir.xz * t) * 0.0065 + vec2(uDrift * 0.012, uDrift * 0.004);
  float n = vnoise(q) * 0.55 + vnoise(q * 2.03 + 7.1) * 0.3 + vnoise(q * 4.1 + 3.3) * 0.15;
  return smoothstep(1.0 - uCover - 0.1, 1.0 - uCover + 0.25, n);
}
#endif
#if CONTACT
// short depth-buffer march toward the light in view space -> tiny crisp contact shadows
// 6 taps at 0.09 blocks cover the same 0.54-block range as the old 10 taps at 0.06 (the falloff is scaled with the count).
// The two projection products are hoisted out of the loop: projection is linear in the sample position, so
// uProj * (o + L t) == (uProj * o) + t * (uProj * L). The sample's own view z is o.z + L.z * t, and the depth it is
// compared against comes from viewZ() above instead of a second matrix multiply per tap.
float contactShadow(vec3 vp){
  vec3 L = normalize((uViewMat * vec4(uLightDir, 0.0)).xyz);
  float jit = hash12(gl_FragCoord.xy + uFrame * 3.1);
  vec3 o = vp + L * (0.03 + 0.002 * -vp.z);
  vec4 c0 = uProj * vec4(o, 1.0), cd = uProj * vec4(L, 0.0);
  float sh = 0.0;
  for (int i = 0; i < 6; i++) {
    float t = (float(i) + jit) * 0.09;
    vec4 cp = c0 + cd * t; vec2 suv = cp.xy / cp.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0) break;
    float dz = viewZ(texture2D(tDepth, suv).r) - (o.z + L.z * t);
    if (dz > 0.02 && dz < 0.35) { sh = 1.0 - float(i) / 6.0; break; }
  }
  return sh;
}
#endif
#if VOLIN
// fraction of sunlight reaching points along the view ray (shadow-map march), weighted by fog density
float volLight(vec3 ro, vec3 rd, float len, float k){
  float jit = hash12(gl_FragCoord.xy + vec2(uFrame * 5.3, uFrame * 1.7));
  float lit = 0.0, wsum = 0.0;
  for (int i = 0; i < 10; i++) {
    float t = (float(i) + jit) / 10.0; t = t * t * len;
    vec3 wp = ro + rd * t;
    float dens = exp(-clamp(wp.y - uFogY, -20.0, 60.0) * k);
    vec4 sp = uShadowMat * vec4(wp, 1.0);
    vec3 s = sp.xyz / sp.w * 0.5 + 0.5;
    float v = 1.0;
    if (s.x > 0.0 && s.y > 0.0 && s.x < 1.0 && s.y < 1.0 && s.z < 1.0) v = texture2D(tShadow, s.xy).r >= s.z - 0.0015 ? 1.0 : 0.0;
    lit += v * dens; wsum += dens;
  }
  return lit / max(wsum, 1e-4);
}
#endif
void main(){
  vec2 uv = vUv;
  if (uUnderwater > 0.5) uv = clamp(uv + vec2(sin(uv.y * 23.0 + uTime * 2.1), cos(uv.x * 19.0 + uTime * 1.7)) * 0.0028, 0.001, 0.999);
  vec3 c = pow(max(texture2D(tScene, uv).rgb, 0.0), vec3(2.2));
  float d = texture2D(tDepth, uv).r;
  vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, min(d, 0.99999) * 2.0 - 1.0, 1.0); vec3 vp = p.xyz / p.w;
  vec3 wd = normalize((uViewInv * vec4(vp, 0.0)).xyz);
  float dist = d < 0.99999 ? length(vp) : 80.0;
  float mu = dot(wd, uLightDir);
  float g = 0.76, g2 = g * g;
  float den = max(1.0 + g2 - 2.0 * g * mu, 1e-4);
  float mie = (1.0 - g2) / (den * sqrt(den)) * 0.08;   // pow(den, 1.5) as den * sqrt(den)
  if (d < 0.99999) {
    if (uSSR > 0.0) { vec4 r = texture2D(tSSR, uv); c = mix(c, r.rgb, clamp(r.a * uSSR, 0.0, 1.0)); }
    float ao = 1.0;
    if (uAO > 0.0) {
      vec2 ar = texture2D(tAO, uv).rg;
      if (uStale.x > 0.5) {
        // reused SSAO: fetch where this surface was; its stored view depth (g) rejects disoccluded pixels (keep the plain tap).
        // R maps NDC through an unnormalised world point, so rc.w is (view depth then) / (view depth now): scale by -vp.z.
        vec4 rc = rpClip(uAOR, uv, d); vec2 ruv = rpUV(rc); float zThen = rc.w * -vp.z;
        if (ruv.x >= 0.0) { vec2 a2 = texture2D(tAO, ruv).rg; if (abs(a2.g - zThen) < 0.05 * zThen + 0.1) ar = a2; }
      }
      ao = mix(1.0, ar.r, uAO);
    }
    if (uGI > 0.0) {
      vec2 guv = uv;
      if (uStale.y > 0.5) { vec2 r = rpUV(rpClip(uGIR, uv, d)); if (r.x >= 0.0) guv = r; }
      c += c * texture2D(tGI, guv).rgb * uGI * ao;
    }
    c *= ao;
    if (uUnderwater < 0.5 && uLightDir.y > 0.0) {
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float litW = smoothstep(0.02, 0.25, lum) * smoothstep(0.0, 0.2, uLightDir.y);
#if CLOUDSH
      if (uCloudSh > 0.0) {
        vec3 wp = (uViewInv * vec4(vp, 1.0)).xyz;
        c *= 1.0 - cloudShadow(wp) * 0.42 * uCloudSh * litW;
      }
#endif
#if CONTACT
      if (uContact > 0.0 && dist < 40.0) c *= 1.0 - contactShadow(vp) * 0.38 * uContact * litW * (1.0 - smoothstep(24.0, 40.0, dist));
#endif
    }
    // aerial perspective: blend (not add) toward the sky-coloured horizon, plus a forward-scatter sun glow
    float amt = (1.0 - exp(-dist * 0.0035)) * uHaze * 0.7 * (1.0 - uUnderwater) * uOpen;
    c = mix(c, uSkyHor, amt) + uHazeCol * amt * mie * 0.5;
  }
  // exponential height fog (analytic optical depth) with sun in-scattering, optionally shadowed
  if (uFog > 0.0 && uUnderwater < 0.5 && d < 0.99999) {   // sky dome already carries its own atmosphere
    vec3 cam = uViewInv[3].xyz;
    float fd = d < 0.99999 ? dist : 220.0;
    float k = 0.08;
    float dy = wd.y * fd * k;
    float od = uFog * uOpen * 0.006 * uFogH * fd * (abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0);   // uFogH = exp(-h0 * k), a per-frame constant
    float T = exp(-min(od, 8.0));
    float ins = 1.0;
    if (uVol > 0.0 && uShadowOn > 0.5) {
      vec2 vuv = uv;
      if (uVolTex > 0.5 && uStale.z > 0.5) { vec2 r = rpUV(rpClip(uVolR, uv, d)); if (r.x >= 0.0) vuv = r; }
#if VOLIN
      ins = mix(1.0, uVolTex > 0.5 ? texture2D(tVolT, vuv).r : volLight(cam, wd, min(fd, 96.0), k), uVol);
#else
      ins = mix(1.0, uVolTex > 0.5 ? texture2D(tVolT, vuv).r : 1.0, uVol);   // volumetrics come from their own pass (sVol)
#endif
      // (VOLIN = 0 only with low-res / half-rate effects, where sVol runs whenever this branch is reached: uVol, uShadowOn
      //  (implies a shadow map) and uFog > 0. Underwater this whole fog block is skipped, as it was with the inline march.)
    }
    vec3 fcol = uSkyHor * mix(0.55, 1.0, ins) + uHazeCol * mie * 0.9 * ins;
    c = c * T + fcol * (1.0 - T);
  }
  if (uUnderwater > 0.5) {
    // wavelength-dependent absorption + in-scatter, and flickering light shafts from above
    vec3 ext = exp(-dist * vec3(0.22, 0.075, 0.045));
    vec3 wcol = uHazeCol * vec3(0.05, 0.22, 0.32);
    c = c * ext + wcol * (1.0 - ext);
    vec2 q = wd.xz / (abs(wd.y) + 0.35);
    float sh = (0.5 + 0.5 * sin(q.x * 7.0 + uTime * 0.6 + sin(q.y * 3.0 + uTime * 0.3))) * (0.5 + 0.5 * sin(q.x * 3.1 - q.y * 5.3 - uTime * 0.45));
    sh = pow(max(sh, 0.0), 3.0) * smoothstep(-0.2, 0.7, wd.y) * (1.0 - exp(-min(dist, 30.0) * 0.1));
    c += uHazeCol * vec3(0.3, 0.6, 0.7) * sh * 0.35;
  }
  gl_FragColor = vec4(c, 1.0);
}`);

  // compile-time feature set of the combine pass (see the note above cloudShadow): settings only, so it never flips mid-game
  // with time of day / diving (those stay uniform branches). Called every frame and by the shader warm-up (main.js SHWARM).
  const combMat = sComb.children[0].material;
  let combSig = '111';   // matches the initial defines below; rebuilt only when a define changes
  function combDefines() {
    const D = combMat.defines;
    const vin = (S.volumetric ?? true) && !(S.fxLowRes || S.fxHalfRate) ? 1 : 0, con = (S.contactShadows ?? true) ? 1 : 0,
      csh = (S.cloudShadows ?? true) && S.clouds !== false ? 1 : 0;
    if (D.VOLIN !== vin || D.CONTACT !== con || D.CLOUDSH !== csh) {
      D.VOLIN = vin; D.CONTACT = con; D.CLOUDSH = csh; combMat.needsUpdate = true; combSig = vin + '' + con + csh;
    }
    return combSig;
  }
  Object.assign(combMat.defines, { VOLIN: 1, CONTACT: 1, CLOUDSH: 1 });   // S is not loaded yet (main.js): first frame syncs

  // ---------- volumetric light term on its own (Options > Optimizations: half-res / every other frame) ----------
  const sVol = mk({ tDepth: { value: null }, tShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() },
    uViewInv: { value: new THREE.Matrix4() }, uFogY: { value: 64 }, uFrame: { value: 0 } }, `
uniform sampler2D tDepth; uniform sampler2D tShadow; uniform mat4 uShadowMat; uniform mat4 uProjInv; uniform mat4 uViewInv; uniform float uFogY; uniform float uFrame;
varying vec2 vUv;
${HASH}
float volLight(vec3 ro, vec3 rd, float len, float k){
  float jit = hash12(gl_FragCoord.xy + vec2(uFrame * 5.3, uFrame * 1.7));
  float lit = 0.0, wsum = 0.0;
  for (int i = 0; i < 10; i++) {
    float t = (float(i) + jit) / 10.0; t = t * t * len;
    vec3 wp = ro + rd * t;
    float dens = exp(-clamp(wp.y - uFogY, -20.0, 60.0) * k);
    vec4 sp = uShadowMat * vec4(wp, 1.0);
    vec3 s = sp.xyz / sp.w * 0.5 + 0.5;
    float v = 1.0;
    if (s.x > 0.0 && s.y > 0.0 && s.x < 1.0 && s.y < 1.0 && s.z < 1.0) v = texture2D(tShadow, s.xy).r >= s.z - 0.0015 ? 1.0 : 0.0;
    lit += v * dens; wsum += dens;
  }
  return lit / max(wsum, 1e-4);
}
void main(){
  float d = texture2D(tDepth, vUv).r;
  vec4 p = uProjInv * vec4(vUv * 2.0 - 1.0, min(d, 0.99999) * 2.0 - 1.0, 1.0); vec3 vp = p.xyz / p.w;
  vec3 wd = normalize((uViewInv * vec4(vp, 0.0)).xyz);
  float fd = d < 0.99999 ? length(vp) : 220.0;
  gl_FragColor = vec4(volLight(uViewInv[3].xyz, wd, min(fd, 96.0), 0.08), 0.0, 0.0, 1.0);
}`);
  // copies a depth texture into the bound depth buffer (staggered shadows: cached terrain depth + per-frame casters)
  const depthCopyMat = new THREE.ShaderMaterial({ vertexShader: VS, uniforms: { tD: { value: null } },
    fragmentShader: `uniform sampler2D tD; varying vec2 vUv; void main(){ gl_FragDepthEXT = texture2D(tD, vUv).r; gl_FragColor = vec4(1.0); }`,
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, colorWrite: false });
  depthCopyMat.extensions.fragDepth = true;
  const sDepthCopy = quad(depthCopyMat);

  // ---------- TAA: reprojection (closest-depth velocity) + YCoCg variance clipping + Catmull-Rom history ----------
  const sTAA = mk({ tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, uReproj: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uFresh: { value: 1 } }, `
uniform sampler2D tCur; uniform sampler2D tHist; uniform sampler2D tDepth; uniform mat4 uReproj;
uniform vec2 uTexel; uniform float uFresh; varying vec2 vUv;
vec3 toY(vec3 c){ return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
vec3 fromY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
vec3 tm(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
vec3 fin(vec3 c){ return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : max(c, 0.0); }
void main(){
  // 3-tap diagonal neighbourhood (centre + both diagonals) + single history tap: 5 texture reads. The variance clip only
  // rejects history that is clearly outside what this frame shows, so two extra taps bought no visible stability -
  // the temporal blend and the depth-guarded reprojection hide the difference at pixel-art scale.
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), curY = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    vec2 o = k == 0 ? vec2(0.0) : k == 1 ? vec2(uTexel.x, uTexel.y) : vec2(-uTexel.x, -uTexel.y);
    vec3 s = toY(tm(fin(texture2D(tCur, vUv + o).rgb)));
    if (k == 0) curY = s;
    m1 += s; m2 += s * s;
  }
  vec3 cur = itm(fromY(curY));
  if (uFresh > 0.5) { gl_FragColor = vec4(cur, 1.0); return; }
  float dmin = texture2D(tDepth, vUv).r;
  // previous-frame clip position in one matrix (uPrevVP * viewInv * projInv are folded on the CPU)
  vec4 pc = uReproj * vec4(vUv * 2.0 - 1.0, min(dmin, 0.99999) * 2.0 - 1.0, 1.0);
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  vec2 huv = vUv - (vUv - puv);
  if (pc.w <= 0.0 || huv.x < 0.0 || huv.y < 0.0 || huv.x > 1.0 || huv.y > 1.0) { gl_FragColor = vec4(cur, 1.0); return; }
  vec3 mean = m1 / 3.0, sig = sqrt(max(m2 / 3.0 - mean * mean, 0.0));
  vec3 hist = toY(tm(fin(texture2D(tHist, huv).rgb)));
  vec3 ext = sig * 1.1 + 1e-4, v = hist - mean, a = abs(v / ext);
  float ma = max(a.x, max(a.y, a.z));
  if (ma > 1.0) hist = mean + v / ma;
  float speed = abs((vUv.x - puv.x) / uTexel.x) + abs((vUv.y - puv.y) / uTexel.y);
  float alpha = mix(0.07, 0.25, clamp(speed / 16.0, 0.0, 1.0));
  gl_FragColor = vec4(fin(itm(fromY(mix(hist, curY, alpha)))), 1.0);
}`);

  // ---------- bloom: soft-knee prefilter, dual-filter down/up mip chain ----------
  const sPre = mk({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 1.0 }, uKnee: { value: 0.5 } }, `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; uniform float uKnee; varying vec2 vUv;
${LUMA}
vec3 pf(vec3 c){
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - uThresh + uKnee, 0.0, 2.0 * uKnee);
  rq = rq * rq / (4.0 * uKnee + 1e-4);
  return c * max(rq, br - uThresh) / max(br, 1e-4);
}
void main(){
  // 4-tap box with karis-style weighting to kill fireflies
  vec3 a = pf(min(texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb, vec3(12.0)));
  vec3 b = pf(min(texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb, vec3(12.0)));
  vec3 c = pf(min(texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb, vec3(12.0)));
  vec3 d = pf(min(texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb, vec3(12.0)));
  float wa = 1.0 / (1.0 + dot(a, LUM)), wb = 1.0 / (1.0 + dot(b, LUM)), wc = 1.0 / (1.0 + dot(c, LUM)), wd = 1.0 / (1.0 + dot(d, LUM));
  gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd), 1.0);
}`);
  const sDown = mk({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  gl_FragColor = vec4(s / 8.0, 1.0);
}`);
  const sUp = mk({ tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: 0.7 } }, `
uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uScatter; varying vec2 vUv;
void main(){
  vec3 s = vec3(0.0);
  s += texture2D(tSrc, vUv + uTexel * vec2(-2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(0.0, -2.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(0.0,  2.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb * 2.0;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb * 2.0;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb * 2.0;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb * 2.0;
  // energy-conserving lerp between this level and the wider upsampled levels
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s / 12.0, uScatter), 1.0);
}`);

  // ---------- god rays (half res): radial march over sky mask with jitter ----------
  const sRays = mk({ tDepth: { value: null }, uSunPos: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uFrame: { value: 0 } }, `
uniform sampler2D tDepth; uniform vec2 uSunPos; uniform float uAspect; uniform float uFrame; varying vec2 vUv;
${HASH}
void main(){
  vec2 d = uSunPos - vUv;
  vec2 st = d / 64.0;
  vec2 uv = vUv + st * hash12(gl_FragCoord.xy + uFrame * 13.7);
  float illum = 0.0, decay = 1.0, wsum = 0.0;
  for (int i = 0; i < 64; i++) {
    uv += st;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    illum += (texture2D(tDepth, uv).r >= 0.99999 ? 1.0 : 0.0) * decay;
    wsum += decay; decay *= 0.972;
  }
  illum /= 30.0;
  float fall = pow(max(0.0, 1.0 - length(d * vec2(uAspect, 1.0)) * 0.75), 2.0);
  gl_FragColor = vec4(vec3(illum * fall), 1.0);
}`);
  const sBlur = mk({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 s = texture2D(tSrc, vUv).rgb * 0.227;
  s += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
  s += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(s, 1.0); }`);
  // anamorphic streaks: a wide horizontal-only smear of the bright pass, added back in the final composite. Real
  // anamorphic lenses stretch point highlights into horizontal bars; the Gaussian falls off slowly so torches, lava and
  // the sun read as thin cinematic lines instead of round glows.
  const sStreak = mk({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 s = vec3(0.0); float ws = 0.0;
  for (int i = -6; i <= 6; i++) {
    float fi = float(i);
    float w = exp(-fi * fi / 16.0);
    s += texture2D(tSrc, vUv + uDir * fi).rgb * w; ws += w;
  }
  gl_FragColor = vec4(s / ws, 1.0);
}`);

  // ---------- auto exposure: log-luminance reduction + temporal adaptation ----------
  const sLum = mk({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
${LUMA}
void main(){
  float s = 0.0;
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
    vec2 o = (vec2(float(i), float(j)) - 1.0) * uTexel;
    s += log(dot(texture2D(tSrc, vUv + o).rgb, LUM) + 1e-4);
  }
  // weight the centre of the screen more
  vec2 q = vUv - 0.5; float w = 1.0 - dot(q, q) * 1.6;
  w *= mix(1.0, 0.45, smoothstep(0.55, 0.95, vUv.y));   // meter the landscape more than the (bright) sky: low-sun scenes no longer go muddy
  gl_FragColor = vec4(s / 9.0 * w, w, 0.0, 1.0);
}`);
  const sRed = mk({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec2 s = vec2(0.0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++)
    s += texture2D(tSrc, vUv + (vec2(float(i), float(j)) - 1.5) * uTexel).rg;
  gl_FragColor = vec4(s / 16.0, 0.0, 1.0);
}`);
  const sAdapt = mk({ tCur: { value: null }, tPrev: { value: null }, uRate: { value: 1 } }, `
uniform sampler2D tCur; uniform sampler2D tPrev; uniform float uRate; varying vec2 vUv;
void main(){
  vec2 c = texture2D(tCur, vec2(0.5)).rg;
  float target = exp(c.r / max(c.g, 1e-3));
  float prev = texture2D(tPrev, vec2(0.5)).r;
  gl_FragColor = vec4(mix(prev, target, uRate), 0.0, 0.0, 1.0);
}`);

  // ---------- final: bloom, rays, exposure, ACES, grade, vignette, grain, CA ----------
  const sFinal = mk({ tLin: { value: null }, tBloom: { value: null }, tRays: { value: null }, tAdapt: { value: null },
    uBloom: { value: 0 }, uRays: { value: 0 }, uRayCol: { value: new THREE.Color() }, uUnderwater: { value: 0 },
    uExposure: { value: 1.35 }, uAuto: { value: 1 }, uCA: { value: 1 }, uGrain: { value: 1 }, uFrame: { value: 0 },
    tProbe: { value: null }, uFlare: { value: 0 }, uSunPos: { value: new THREE.Vector2() }, uAspect: { value: 1 },
    uRain: { value: 0 }, uTime: { value: 0 }, uTonemap: { value: 1 }, uTintLo: { value: new THREE.Vector3(0.97, 0.99, 1.04) },
    uTintHi: { value: new THREE.Vector3(1.03, 1.0, 0.96) }, uSat: { value: 1.12 }, uCon: { value: 0.12 }, uLift: { value: 0 },
    uPurk: { value: 0 }, uSharp: { value: 0 }, uTexel: { value: new THREE.Vector2() },
    tDepth: { value: null }, tClar: { value: null }, uClarity: { value: 0 },
    uGlare: { value: 0 }, uHurt: { value: 0 }, uWetFx: { value: 0 }, uSnowFx: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 },
    uSatU: { value: 1 }, uConU: { value: 0 }, uVig: { value: 1 },
    tStreak: { value: null }, uStreak: { value: 0 },
    uHalation: { value: 0 }, uDirt: { value: 0 },
    uClarR: { value: new THREE.Matrix4() }, uBloomR: { value: new THREE.Matrix4() }, uRaysR: { value: new THREE.Matrix4() }, uStale: { value: new THREE.Vector3() } }, `
uniform sampler2D tLin; uniform sampler2D tBloom; uniform sampler2D tRays; uniform sampler2D tAdapt;
uniform float uBloom; uniform float uRays; uniform vec3 uRayCol; uniform float uUnderwater; uniform float uExposure;
uniform float uAuto; uniform float uCA; uniform float uGrain; uniform float uFrame; varying vec2 vUv;
uniform sampler2D tProbe; uniform float uFlare; uniform vec2 uSunPos; uniform float uAspect; uniform float uRain; uniform float uTime;
uniform float uTonemap; uniform vec3 uTintLo; uniform vec3 uTintHi; uniform float uSat; uniform float uCon; uniform float uLift;
uniform float uPurk; uniform float uSharp; uniform vec2 uTexel;
uniform sampler2D tDepth; uniform sampler2D tClar; uniform float uClarity;
uniform float uGlare; uniform float uHurt; uniform float uWetFx; uniform float uSnowFx; uniform float uNear; uniform float uFar;
uniform float uSatU; uniform float uConU; uniform float uVig;
uniform sampler2D tStreak; uniform float uStreak;
uniform float uHalation; uniform float uDirt;
uniform mat4 uClarR; uniform mat4 uBloomR; uniform mat4 uRaysR; uniform vec3 uStale;
${HASH}
${LUMA}
float vnoise(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),f.x), mix(hash12(i+vec2(0.0,1.0)),hash12(i+vec2(1.0,1.0)),f.x), f.y); }
${REPROJ}
vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 acesFitted(vec3 c){
  const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  return clamp(OUT * RRTAndODTFit(IN * c), 0.0, 1.0);
}
// AgX (Sobotka; minimal fit by Wrensch) -> returns linear display values
vec3 agxCurve(vec3 x){ vec3 x2 = x * x; vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 c){
  const mat3 AIN = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
                        0.0784335999999992, 0.878468636469772, 0.0784336,
                        0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 AOUT = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
                         -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
                         -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  c = AIN * max(c, 0.0);
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  c = agxCurve(c);
  float l = dot(c, LUM); c = l + 1.15 * (c - l); // gentle 'punchy' look
  c = AOUT * c;
  return clamp(pow(max(c, 0.0), vec3(2.2)), 0.0, 1.0);
}
vec3 hable(vec3 x){ return ((x * (0.15 * x + 0.05) + 0.004) / (x * (0.15 * x + 0.5) + 0.06)) - 0.0666667; }
vec3 filmic(vec3 c){ return clamp(hable(c * 2.0) / hable(vec3(11.2)), 0.0, 1.0); }
vec2 drops(vec2 uv){
  vec2 o = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k), sc = 5.0 + fk * 4.0;
    vec2 g = uv * vec2(uAspect, 1.0) * sc; g.y += uTime * (0.03 + fk * 0.03);
    vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    float h = hash12(id + fk * 17.0);
    if (h < uRain * 0.55) {
      float life = fract(uTime * 0.12 + h * 7.0);
      vec2 cp = (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.5;
      vec2 dv = f - cp; float r = 0.16 * (1.0 - life * 0.5);
      float m = 1.0 - smoothstep(r * 0.55, r, length(dv));
      o += dv * m * (1.0 - life) * 0.35 / sc * vec2(1.0 / uAspect, 1.0);
    }
  }
  return o;
}
void main(){
  vec2 uv = vUv;
  if (uRain > 0.01) uv -= drops(vUv);
  vec2 q = uv - 0.5;
  vec3 c;
  if (uHurt > 0.0) {
    vec2 off = q * (0.012 + dot(q, q) * 0.03) * uHurt;
    c = vec3(texture2D(tLin, uv + off).r, texture2D(tLin, uv).g, texture2D(tLin, uv - off).b);
  } else if (uCA > 0.0) {
    vec2 off = q * dot(q, q) * 0.006 * uCA;
    c = vec3(texture2D(tLin, uv + off).r, texture2D(tLin, uv).g, texture2D(tLin, uv - off).b);
  } else c = texture2D(tLin, uv).rgb;
  if (uSharp > 0.0) {
    vec3 cc = texture2D(tLin, uv).rgb;
    vec3 n4 = texture2D(tLin, uv + vec2(uTexel.x, 0.0)).rgb + texture2D(tLin, uv - vec2(uTexel.x, 0.0)).rgb
            + texture2D(tLin, uv + vec2(0.0, uTexel.y)).rgb + texture2D(tLin, uv - vec2(0.0, uTexel.y)).rgb;
    c = max(c + clamp((cc - n4 * 0.25) * uSharp, -cc * 0.5, cc * 0.5), 0.0);
  }
  // reused (older) clarity / bloom / god-ray buffers: look them up where this pixel was when they were made
  float dS = uStale.x + uStale.y + uStale.z > 0.5 ? texture2D(tDepth, uv).r : 1.0;
  vec2 cuv = uv, buv = uv, ruv = uv;
  if (uStale.x > 0.5) { vec2 r = rpUV(rpClip(uClarR, uv, dS)); if (r.x >= 0.0) cuv = r; }
  if (uStale.y > 0.5) { vec2 r = rpUV(rpClip(uBloomR, uv, dS)); if (r.x >= 0.0) buv = r; }
  if (uStale.z > 0.5) { vec2 r = rpUV(rpClip(uRaysR, uv, dS)); if (r.x >= 0.0) ruv = r; }
  // clarity: local-contrast boost on luminance (unsharp mask vs a half-res blur), soft-limited
  if (uClarity > 0.0) {
    float lc = dot(c, LUM), lb = dot(texture2D(tClar, cuv).rgb, LUM);
    float det = (lc - lb) / (lb + 0.15);
    det = det / (1.0 + abs(det) * 2.0);
    c *= max(0.0, 1.0 + det * uClarity * smoothstep(0.0, 0.05, lc));
  }
  c += texture2D(tBloom, buv).rgb * uBloom;
  if (uStreak > 0.0) c += texture2D(tStreak, buv).rgb * uStreak * vec3(1.0, 0.82, 0.62);
  if (uHalation > 0.0) {
    vec3 hb = texture2D(tBloom, buv).rgb;
    float hl = dot(hb, LUM);
    c += hb * vec3(1.0, 0.42, 0.16) * uHalation * (0.45 + 0.55 * smoothstep(0.0, 0.4, hl));
  }
  if (uDirt > 0.0) {
    vec2 dq = uv * vec2(2.6, 2.2);
    float d1 = vnoise(dq * 1.3 + 4.0) * 0.55 + vnoise(dq * 3.1 + 1.7) * 0.3 + vnoise(dq * 7.3 + 9.2) * 0.15;
    float dirt = smoothstep(0.58, 0.9, d1) * smoothstep(0.15, 0.65, length(q) * 1.25);
    c += texture2D(tBloom, buv).rgb * dirt * uDirt * vec3(1.0, 0.82, 0.58);
  }
  if (uRays > 0.0) c += uRayCol * texture2D(tRays, ruv).r * uRays;
  if (uFlare > 0.0) {
    float vis = texture2D(tProbe, vec2(0.5)).g * uFlare;
    if (vis > 0.001) {
      vec2 asp = vec2(uAspect, 1.0);
      vec2 axis = vec2(0.5) - uSunPos;
      vec3 fl = vec3(0.0);
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float t = 0.35 + fi * 0.38;
        vec2 gp = uSunPos + axis * t * 1.3;
        float rad = 0.025 + fract(fi * 0.37) * 0.06;
        float dg = length((uv - gp) * asp);
        vec3 tint = mix(vec3(1.0, 0.55, 0.25), vec3(0.3, 0.6, 1.0), fract(fi * 0.53));
        fl += tint * (1.0 - smoothstep(rad * 0.6, rad, dg)) * 0.03;
      }
      // soft halo ring around the screen centre-opposite point
      float dh = length((uv - (vec2(0.5) + axis * 0.4)) * asp);
      fl += vec3(0.5, 0.7, 1.0) * exp(-(dh - 0.32) * (dh - 0.32) * 784.0) * 0.018;
      // sun starburst glow
      float ds = length((uv - uSunPos) * asp);
      fl += vec3(1.0, 0.9, 0.75) * 0.012 / (ds * 12.0 + 0.2);
      c += fl * uRayCol * vis;
    }
  }
  // veiling glare: broad, low halo that washes contrast when looking toward the sun
  if (uGlare > 0.0) {
    float gv = texture2D(tProbe, vec2(0.5)).g * uGlare;
    if (gv > 0.001) {
      float dsg = length((uv - uSunPos) * vec2(uAspect, 1.0));
      vec3 veil = uRayCol * gv * (0.05 * exp(-dsg * 2.2) + 0.012);
      float vl = dot(c, LUM);
      c = mix(c, vec3(vl), gv * 0.12) + veil;
    }
  }
  if (uUnderwater > 0.5) c *= vec3(0.45, 0.7, 1.0);
  float e = uExposure;
  if (uAuto > 0.5) { float avg = texture2D(tAdapt, vec2(0.5)).r; e *= clamp(pow(0.2 / max(avg, 1e-4), 0.6), 0.5, 2.0); }
  c *= e;
  // rain wetness: slightly darker, less saturated; snow glare: exposure pulled down a touch
  if (uWetFx > 0.0) { float wl = dot(c, LUM); c = mix(c, vec3(wl), 0.18 * uWetFx) * (1.0 - 0.1 * uWetFx); }
  if (uSnowFx > 0.0) c *= 1.0 - 0.15 * uSnowFx * smoothstep(0.4, 1.5, dot(c, LUM));
  if (uHurt > 0.0) c = mix(c, c * vec3(1.25, 0.8, 0.8), uHurt * 0.5);
  // Purkinje shift: dim scenes drift toward rod (scotopic) vision - bluer, desaturated
  if (uPurk > 0.0) {
    float pl = dot(c, LUM);
    float pw = uPurk * (1.0 - smoothstep(0.03, 0.9, pl));
    float scot = dot(c, vec3(0.05, 0.55, 0.40));
    c = mix(c, scot * vec3(0.6, 0.82, 1.25), pw * 0.8);
  }
  if (uTonemap < 0.5) c = acesFitted(c * 1.1);
  else if (uTonemap < 1.5) c = agx(c * 1.05);
  else c = filmic(c);
  // grade: split toning (shadow / highlight tints), saturation, filmic S-curve, shadow lift
  float l = dot(c, LUM);
  c *= mix(uTintLo, uTintHi, smoothstep(0.08, 0.8, l));
  c = mix(vec3(l), c, uSat * uSatU);
  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), clamp(uCon + uConU, -0.6, 1.0));
  c = clamp(c, 0.0, 1.0);
  c += uLift * uTintLo * (1.0 - c);
  c *= max(0.0, 1.0 - dot(q, q) * 0.5 * uVig);
  vec3 g = pow(max(c, 0.0), vec3(1.0 / 2.2));
  g += (hash12(gl_FragCoord.xy + fract(uFrame * 0.618) * 100.0) - 0.5) * (0.012 * uGrain + 1.0 / 255.0);
  g = clamp(g, 0.0, 1.0);
  gl_FragColor = vec4(g, dot(g, vec3(0.299, 0.587, 0.114)));
}`);
  const sFXAA = mk({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uOn: { value: 1 } }, `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uOn; varying vec2 vUv;
void main(){
  vec4 M = texture2D(tSrc, vUv);
  if (uOn < 0.5) { gl_FragColor = vec4(M.rgb, 1.0); return; }
  float lNW = texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).a;
  float lNE = texture2D(tSrc, vUv + vec2( 1.0, -1.0) * uTexel).a;
  float lSW = texture2D(tSrc, vUv + vec2(-1.0,  1.0) * uTexel).a;
  float lSE = texture2D(tSrc, vUv + vec2( 1.0,  1.0) * uTexel).a;
  float lM = M.a;
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.0312, lMax * 0.125)) { gl_FragColor = vec4(M.rgb, 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * uTexel;
  vec3 a = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
  float lB = dot(b, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4((lB < lMin || lB > lMax) ? a : b, 1.0);
}`);

  function init(r) { renderer = r; quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); }
  const HF = (w, h, filter) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h),
    { type: THREE.HalfFloatType, depthBuffer: false, minFilter: filter || THREE.LinearFilter, magFilter: filter || THREE.LinearFilter });
  function ensure(w, h) {
    const req = +S.shadowRes || 0;
    if (req !== shadowReq) {
      shadowReq = req;
      // "Shadow quality" now goes up to 32K in the options. WebGL's MAX_TEXTURE_SIZE is 16K on virtually every GPU
      // (some report 32K but cannot back a 4 GB colour + depth pair in a browser), so the actual map is clamped to
      // the hardware limit and 16K overall. shadowRes is the size actually allocated (the shader texel size uses it).
      const maxTex = Math.min(16384, renderer.capabilities.maxTextureSize || 4096);
      const px = Math.min(req, maxTex);
      if (px !== req && req > 0) console.warn('[fx] shadow map ' + req + ' clamped to ' + px + ' (GPU limit)');
      shadowRT?.dispose(); shadowRT = null; shadowRes = px; shValid = false;
      if (shadowRes) { shadowRT = new THREE.WebGLRenderTarget(shadowRes, shadowRes); shadowRT.depthTexture = new THREE.DepthTexture(shadowRes, shadowRes); }
      staticRT?.dispose(); staticRT = null; stValid = false;
    }
    if (!lumRT.length) {
      lumRT = [HF(64, 64), HF(16, 16), HF(4, 4), HF(1, 1)];
      adaptRT = [HF(1, 1, THREE.NearestFilter), HF(1, 1, THREE.NearestFilter)];
      probeRT = [HF(1, 1, THREE.NearestFilter), HF(1, 1, THREE.NearestFilter)];
    }
    const lowFx = !!S.fxLowRes;
    const key = w + 'x' + h + (lowFx ? 'q' : ''); if (key === size) return; size = key;
    [rtCloud, rtVol, ...taaRT, rtScene, rtLin, rtLDR, rtAO1, rtAO2, rtR1, rtR2, rtSSR, rtRefr, rtGI1, rtGI2, rtDof, rtPost, rtClar1, rtClar2, rtStreak1, rtStreak2, ...bloomDown, ...bloomUp].forEach(t => t?.dispose());
    rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    rtScene.depthTexture = new THREE.DepthTexture(w, h);
    rtLin = HF(w, h); rtRefr = HF(w, h, THREE.NearestFilter);
    rtLDR = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    const qw = lowFx ? Math.max(1, w >> 2) : hw, qh = lowFx ? Math.max(1, h >> 2) : hh;   // SSAO buffers (quarter res when low)
    rtAO1 = HF(qw, qh); rtAO2 = HF(qw, qh); rtVol = HF(hw, hh); aoAge = giAge = volAge = 99;
    rtCloud = HF(hw, hh, THREE.NearestFilter); cloudMaskOk = false;   // half-res cloud slab (filtered by hand in the sky shader)
    const rw = Math.max(1, w >> 2), rh = Math.max(1, h >> 2);   // god rays + clarity are soft glows: quarter res is enough
    rtR1 = HF(rw, rh); rtR2 = HF(rw, rh);
    // SSGI is a heavily blurred, low-frequency bounce term: it is marched at quarter res (4x fewer of its scattered depth /
    // colour taps; ~0.41 -> 0.12 ms at 4K) and blurred with the same screen-space footprint as before (see the blur below)
    rtSSR = HF(hw, hh); rtGI1 = HF(Math.max(1, w >> 2), Math.max(1, h >> 2)); rtGI2 = HF(Math.max(1, w >> 2), Math.max(1, h >> 2)); rtDof = HF(hw, hh); rtPost = HF(w, h);
    rtClar1 = HF(rw, rh); rtClar2 = HF(rw, rh);
    rtStreak1 = HF(rw, rh); rtStreak2 = HF(rw, rh);   // anamorphic streak: same quarter-res soft-glow budget
    taaRT = [HF(w, h), HF(w, h)]; taaFresh = true;
    havePrev = false;
    bloomAge = clarAge = 99;
    bloomDown = []; bloomUp = [];
    let bw = hw, bh = hh;
    for (let i = 0; i < 5 && bw >= 2 && bh >= 2; i++) {
      bloomDown.push(HF(bw, bh)); bloomUp.push(HF(bw, bh));
      bw >>= 1; bh >>= 1;
    }
  }
  // shadow-map cache: re-render only when the sun moved, the (texel-snapped) shadow camera moved, chunk geometry changed,
  // or a caster (you, other players, held items) moved / animated
  const shKeyM = new THREE.Matrix4(), shDir = new THREE.Vector3(); let shRev = -1, shSig = '', shAge = 0, shValid = false;
  // staggered shadows: terrain depth lives in staticRT (re-rendered at most every N frames, with the camera it was made from);
  // each frame that a player / held item moved, it is copied into shadowRT and the moving casters are drawn on top
  let staticRT = null, stValid = false, stFrame = -999, stRev = -1, stSig = '';
  const stCam = new THREE.OrthographicCamera(), stKeyM = new THREE.Matrix4(), stDir = new THREE.Vector3();
  let rtVol = null, aoAge = 99, giAge = 99, volAge = 99, bloomAge = 99, clarAge = 99;
  // jittered view-projection each reusable buffer was rendered with (see REPROJ), and this frame's VP / its inverse
  const aoVP = new THREE.Matrix4(), giVP = new THREE.Matrix4(), volVP = new THREE.Matrix4(), clarVP = new THREE.Matrix4(), bloomVP = new THREE.Matrix4(), raysVP = new THREE.Matrix4();
  const curVP = new THREE.Matrix4(), curVPInv = new THREE.Matrix4();
  // uniform R for a buffer made with vp; returns 1 when it must be reprojected (made for another camera), else 0
  const reproj = (vp, R) => { if (vp.equals(curVP)) return 0; R.multiplyMatrices(vp, curVPInv); return 1; };
  // noise seed of a half-rate effect (set per frame in renderFrame, see there)
  let seedHalf = false;
  const noiseSeed = n => (seedHalf ? frame >> 1 : frame) % n;
  // camera cut (teleport, respawn, dimension change): the reusable half-rate buffers no longer cover the view, and their
  // off-screen reprojection fallback would show the old place for a frame - render them all fresh instead
  const cutPos = new THREE.Vector3(), cutPrev = new THREE.Vector3(); let cutHave = false;
  function cameraCut(camera) {
    cutPos.setFromMatrixPosition(camera.matrixWorld);
    if (cutHave && cutPos.distanceToSquared(cutPrev) > 64) { aoAge = giAge = volAge = bloomAge = clarAge = 99; raysAge = 0; }
    cutPrev.copy(cutPos); cutHave = true;
  }
  function casterSig() {
    let s = 0;
    if (typeof player !== 'undefined' && player) {
      const P = player; s += P.pos.x * 1.3 + P.pos.y * 2.7 + P.pos.z * 0.9 + P.yaw * 5 + P.pitch * 7 + (P.animWalk || 0) * 3 + (P.sneak ? 13 : 0);
      if (typeof handSwingP !== 'undefined') s += handSwingP * 11;
      if (typeof held === 'function') { const h = held(); s += (h ? h.id : 0) * 0.37; }
      if (typeof avatar !== 'undefined' && avatar) s += avatar.g.visible || avatar.shadowOnly ? 17 : 0;
    }
    return s.toFixed(3);
  }
  // Sticky sun direction and map centre (measured: High, moving 10 blocks/s or just standing through the day cycle, the
  // terrain depth was redrawn every 2nd frame - 126 draws, ~0.17 ms CPU at 720p): the sun is kept until it has swung
  // ~0.04 deg with staggered shadows (~0.08 deg unstaggered, as before; either way a caster's shadow moves well under one
  // shadow-map texel between refreshes: ~0.13 s of the day cycle), the centre until you are 1 block away from it. The map
  // is texel-snapped, so a re-centred map holds the same depths for the same world points: staying on the old centre only
  // moves the far fade-out border (72-112 blocks away) by up to that 1 block.
  const shC = new THREE.Vector3(), _shV = new THREE.Vector3(); let shCOk = false;
  function renderShadows(scene, center, lightDir) {
    const R = S.shadowDist;
    const stag = +S.shadowStagger || 0, stg = stag > 1 && renderer.capabilities.isWebGL2;
    // while the sun has moved less than the threshold keep aiming along the cached direction, so the camera matrix stays identical
    const cDir = stg ? stDir : shDir, sunSame = (stg ? stValid : shValid) && cDir.dot(lightDir) > 1 - (stg ? 2.5e-7 : 1e-6);
    if (sunSame) lightDir = cDir;
    if (!shCOk || shC.distanceToSquared(center) > 1) { shC.copy(center); shCOk = true; }
    center = shC;
    shadowCam.left = -R; shadowCam.right = R; shadowCam.top = R; shadowCam.bottom = -R; shadowCam.updateProjectionMatrix();
    shadowCam.position.copy(center).addScaledVector(lightDir, 300);
    shadowCam.lookAt(center); shadowCam.updateMatrixWorld();
    // snap to shadow texels so edges don't shimmer as you move
    const v = _shV.copy(center).applyMatrix4(shadowCam.matrixWorldInverse), texel = 2 * R / shadowRes;
    shadowCam.translateX(v.x - Math.round(v.x / texel) * texel);
    shadowCam.translateY(v.y - Math.round(v.y / texel) * texel);
    shadowCam.updateMatrixWorld();
    const sig = casterSig();
    if (stg) { renderShadowsStaggered(scene, lightDir, sig, stag); return; }
    stValid = false;
    if ((S.shadowCache ?? true) && sunSame && shAge < 240 && worldRev === shRev && sig === shSig
      && shKeyM.equals(shadowCam.matrixWorldInverse)) { shAge++; RSTATS.shadowC++; RSTATS.shadow = 'cached'; return; }
    shValid = true; shAge = 0; shRev = worldRev; shSig = sig; if (lightDir !== shDir) shDir.copy(lightDir); shKeyM.copy(shadowCam.matrixWorldInverse);
    RSTATS.shadowR++; RSTATS.shadow = 'rendered';
    if (typeof CULL !== 'undefined') CULL.use(true);   // hidden-to-the-camera terrain still casts shadows into view
    const bg = scene.background; scene.background = null;
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(scene, shadowCam);
    // Players (you and everyone else) cast shadows too: their body parts are on layer 4 (markShadowCaster).
    // A plain depth material: the block-atlas one above would cut holes in their box models.
    // In first person your own body is hidden on screen but still drawn here, so you see your shadow.
    const own = typeof avatar !== 'undefined' && avatar && avatar.shadowOnly ? avatar.g : null;
    if (own) own.visible = true;
    const autoClear = renderer.autoClear; renderer.autoClear = false;
    shadowCam.layers.set(4); scene.overrideMaterial = casterDepthMat;
    renderer.render(scene, shadowCam);
    // held items (yours and other players'): layer 5, atlas alpha-tested so flat sprite items cast their outline, not a square
    shadowCam.layers.set(5); scene.overrideMaterial = depthMat;
    renderer.render(scene, shadowCam);
    shadowCam.layers.set(1); renderer.autoClear = autoClear;
    if (own) own.visible = false;
    scene.overrideMaterial = null; scene.background = bg;
    if (typeof CULL !== 'undefined') CULL.use(false);
    chunkShared.uShadow.value = shadowRT.depthTexture;
    chunkShared.uShadowMat.value.multiplyMatrices(shadowCam.projectionMatrix, shadowCam.matrixWorldInverse);
    chunkShared.uShadowTexel.value = 1 / shadowRes;
  }
  function drawCasters(scene, cam) {
    const own = typeof avatar !== 'undefined' && avatar && avatar.shadowOnly ? avatar.g : null;
    if (own) own.visible = true;
    const autoClear = renderer.autoClear; renderer.autoClear = false;
    cam.layers.set(4); scene.overrideMaterial = casterDepthMat; renderer.render(scene, cam);
    cam.layers.set(5); scene.overrideMaterial = depthMat; renderer.render(scene, cam);
    cam.layers.set(1); renderer.autoClear = autoClear;
    if (own) own.visible = false;
    scene.overrideMaterial = null;
  }
  // cached terrain depth -> shadow map: a framebuffer blit (same size, both DEPTH_COMPONENT16) is a plain copy; the full-screen
  // gl_FragDepth pass it replaces cost ~0.1 ms a frame at 4096^2 whenever you moved. shadowRT must be the bound target.
  function blitDepth(src, dst) {
    const gl = renderer.getContext(), pr = renderer.properties;
    const sf = pr.get(src).__webglFramebuffer, df = pr.get(dst).__webglFramebuffer;
    if (!renderer.capabilities.isWebGL2 || !sf || !df || src.width !== dst.width || src.height !== dst.height) return false;
    renderer.state.buffers.depth.setMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sf);
    gl.blitFramebuffer(0, 0, src.width, src.height, 0, 0, dst.width, dst.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, df);   // three bound FRAMEBUFFER (draw + read) to dst: leave it that way
    return true;
  }
  function renderShadowsStaggered(scene, lightDir, sig, stag) {
    if (!staticRT) { staticRT = new THREE.WebGLRenderTarget(shadowRes, shadowRes); staticRT.depthTexture = new THREE.DepthTexture(shadowRes, shadowRes); stValid = false; }
    const sunJump = !stValid || stDir.dot(lightDir) < 1 - 2e-4;   // the sun swung noticeably (or nothing cached yet): refresh now
    const stale = !stValid || worldRev !== stRev || !stDir.equals(lightDir) || !stKeyM.equals(shadowCam.matrixWorldInverse);
    let terrain = false;
    if (sunJump || (stale && (frame - stFrame + 100000) % 100000 >= stag)) {   // the frame counter wraps at 100000
      terrain = true; stValid = true; stFrame = frame; stRev = worldRev; stDir.copy(lightDir); stKeyM.copy(shadowCam.matrixWorldInverse);
      stCam.copy(shadowCam); stCam.updateMatrixWorld(); stCam.layers.set(1);
      if (typeof CULL !== 'undefined') CULL.use(true);
      const bg = scene.background; scene.background = null;
      scene.overrideMaterial = depthMat;
      renderer.setRenderTarget(staticRT); renderer.clear(); renderer.render(scene, stCam);
      scene.overrideMaterial = null; scene.background = bg;
      if (typeof CULL !== 'undefined') CULL.use(false);
      RSTATS.shadowR++;
    }
    if (terrain || sig !== stSig) {
      stSig = sig;
      renderer.setRenderTarget(shadowRT);
      if (!blitDepth(staticRT, shadowRT)) { const dc = depthCopyMat.uniforms; dc.tD.value = staticRT.depthTexture; renderer.clear(); renderer.render(sDepthCopy, quadCam); }
      const bg = scene.background; scene.background = null;
      drawCasters(scene, stCam);
      scene.background = bg;
      RSTATS.shadow = terrain ? 'staggered: terrain + casters' : 'staggered: casters only';
    } else { RSTATS.shadowC++; RSTATS.shadow = 'staggered: cached'; }
    shValid = false;   // the non-staggered cache must rebuild if the option is switched off
    chunkShared.uShadow.value = shadowRT.depthTexture;
    chunkShared.uShadowMat.value.multiplyMatrices(stCam.projectionMatrix, stCam.matrixWorldInverse);
    chunkShared.uShadowTexel.value = 1 / shadowRes;
  }
  const pass = (s, target) => { renderer.setRenderTarget(target); renderer.render(s, quadCam); };
  // ---------- half-res volumetric clouds ----------
  // The cumulus slab is the most expensive part of the sky shader (~85% of it: 7 raymarch steps of value-noise fbm plus a
  // light probe each) and it is a soft, low-frequency signal. In the main view it is marched at half resolution into rtCloud
  // (scattered light + transmittance) and the full-res sky pass (same shader, CLOUDTEX) filters it back per pixel, keeping
  // sun, moon, stars and cirrus at full resolution. Mirrors / planar water keep the original single-pass sky material.
  // These live for the whole session (size-independent; the mesh shares skyDome's geometry), so ensure() does not recreate
  // them and, as there is no renderer teardown / context-loss path, they are never disposed.
  let skyPassMat = null, skyTexMat = null, cloudScene = null, cloudMesh = null;
  function cloudPass(camera, w, h) {
    if (!skyPassMat) { skyPassMat = SKY.createVariant(skyMat, 'pass'); skyTexMat = SKY.createVariant(skyMat, 'tex'); }   // (or made by skyMats)
    if (!cloudScene) {
      cloudScene = new THREE.Scene(); cloudScene.autoUpdate = false;
      cloudMesh = new THREE.Mesh(skyDome.geometry, skyPassMat); cloudMesh.frustumCulled = false; cloudScene.add(cloudMesh);
    }
    if (skyTexMat.defines.NIGHTSKY !== skyMat.defines.NIGHTSKY) { skyTexMat.defines.NIGHTSKY = skyMat.defines.NIGHTSKY; skyTexMat.needsUpdate = true; }
    cloudMesh.position.copy(skyDome.position); cloudMesh.updateMatrixWorld();
    const u = skyMat.uniforms;
    u.tClouds.value = rtCloud.texture; u.uCloudSize.value.set(rtCloud.width, rtCloud.height); u.uViewPx.value.set(w, h);
    u.tPrevDepth.value = rtScene.depthTexture; u.uMaskOn.value = cloudMaskOk ? 1 : 0;   // last frame's depth: still in rtScene
    renderer.setRenderTarget(rtCloud); renderer.render(cloudScene, camera);
    u.tPrevDepth.value = null;
  }
  const tmpV = new THREE.Vector3(), fwd = new THREE.Vector3();
  // Screen rectangle (pixels) that the water drawn this frame can read the refraction snapshot from: the projected boxes of
  // the visible water meshes, padded by the largest refraction offset the water shader applies (0.075 of the screen) plus a
  // margin. null = copy the whole screen (camera near / under the surface, where the underwater reflection march and Snell's
  // window can read anywhere, or a box reaching behind the camera).
  const wrV = new THREE.Vector3(), wrM = new THREE.Matrix4(), wrOut = [0, 0, 0, 0];   // result reused: read at once by the caller
  function waterRect(camera, w, h) {
    if (typeof chunks === 'undefined' || camera.position.y < (typeof SEA !== 'undefined' ? SEA : 32) + 3) return null;
    wrM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1, any = false;
    for (const c of chunks.values()) {
      const m = c.wmesh; if (!m || !m.visible) continue;
      const bb = m.geometry.boundingBox; if (!bb) return null;
      any = true;
      for (let i = 0; i < 8; i++) {
        wrV.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
        const e = wrM.elements, X = wrV.x, Y = wrV.y, Z = wrV.z, cw = e[3] * X + e[7] * Y + e[11] * Z + e[15];
        if (cw <= 0.05) return null;
        const nx = (e[0] * X + e[4] * Y + e[8] * Z + e[12]) / cw, ny = (e[1] * X + e[5] * Y + e[9] * Z + e[13]) / cw;
        if (nx < x0) x0 = nx; if (nx > x1) x1 = nx; if (ny < y0) y0 = ny; if (ny > y1) y1 = ny;
      }
      if (x0 <= -1 && y0 <= -1 && x1 >= 1 && y1 >= 1) return null;   // already the whole screen
    }
    if (!any) return null;
    const pad = 0.26 + 8 / Math.min(w, h);   // NDC: ~2 x 0.09 refraction + dispersion reach + a few pixels
    x0 = Math.max(-1, x0 - pad); y0 = Math.max(-1, y0 - pad); x1 = Math.min(1, x1 + pad); y1 = Math.min(1, y1 + pad);
    if (x1 <= x0 || y1 <= y0) return null;
    const px = Math.floor((x0 + 1) * 0.5 * w), py = Math.floor((y0 + 1) * 0.5 * h);
    wrOut[0] = px; wrOut[1] = py; wrOut[2] = Math.ceil((x1 + 1) * 0.5 * w) - px; wrOut[3] = Math.ceil((y1 + 1) * 0.5 * h) - py;
    return wrOut;
  }
  // opaque scene into rtScene
  // Depth pre-pass (measured, 4K High: near terrain shading 0.89 -> 0.45 ms for a ~0.1 ms pre-pass, frame -0.4 ms;
  // pixel-identical screenshots): the near opaque terrain (the full-detail matOpaque / matOpaqueG chunks inside 40 blocks,
  // which cover most of the screen and carry the expensive relief / specular code) is first drawn depth-only with its own
  // shaders cut short after the alpha test (PREPASS: same coverage and, with the invariant gl_Position, the same depths),
  // then the full shader runs with an EQUAL depth test, once per visible pixel instead of once per overlapping face.
  // Far chunks keep their normal depth test against it (one pre-pass draw per far section cost more CPU than the cheap
  // far shader saves: Cinematic, 12 chunks). Costs ~10 more draws a frame; High measured 720p -0.05 ms, 1080p -0.08 ms,
  // 4K -0.39 ms, Cinematic 4K -0.36 ms. Skipped only for tiny render targets (where draws, not pixels, dominate).
  // Invariance is not taken on trust: each program pair is checked once on the running GPU (self-test below) and the
  // pre-pass stays off until it has passed. A less-or-equal main pass would tolerate a driver that puts fragments nearer
  // than its pre-pass, but measured 0.07 ms slower at 4K High (same pixels) and still leaves holes where it puts them
  // farther, so the self-test is the guard and EQUAL stays.
  // No polygon offset: a bias would let surfaces just behind the front one shade too (crossed plant quads near their
  // intersection, torches / ladders against walls, the stacked boxes of stairs and slabs, grazing-angle floors where the
  // slope term grows), and the last one drawn would win, so the picture would change.
  let preMat = null, preMatG = null, preAuto = false;
  // "auto": the pre-pass trades extra geometry draws for less fragment overdraw, so it only pays off while the GPU is the
  // limiter. Dynamic resolution lowers its render scale exactly when that is the case; at full scale the draw calls cost
  // more than the overdraw they save (measured: -0.11 ms GPU, +163 draws at 1080p; at 4K it saves 0.46 ms but still adds
  // the same 163 draws). With dynamic resolution off, keep the old resolution rule.
  const preOn = (w, h) => {
    const o = S.depthPrepass ?? 'auto';
    if (o !== 'auto') return !!o;
    if (!S.dynRes || typeof PERF === 'undefined') return w * h >= 6e5;
    const s = PERF.scale;
    if (s < 0.9) preAuto = true; else if (s > 0.98) preAuto = false;
    // Full-scale 4K still profits from the overdraw saving (0.46 ms measured); 1080p does not.
    return preAuto || w * h >= 4e6;
  };
  const preSw = [];
  function preMats() {
    if (preMat) return;
    const mk = m => { const p = m.clone(); p.uniforms = m.uniforms; p.defines = { SP: 1, MIRRORS: 0, WET: 0, REFR: 0, FAR: 0, PREPASS: 1 }; p.colorWrite = false; return p; };
    preMat = mk(matOpaque); preMatG = mk(matOpaqueG);
  }
  function prepass(scene, camera) {
    preMats();
    const mask = camera.layers.mask;
    try {
      for (const c of chunks.values()) { const m = c.mesh; if (!m || !m.visible) continue; const m0 = m.material[0];
        preSw.push(m, m0); if (m0 === matOpaque) m.material[0] = preMat; else if (m0 === matOpaqueG) m.material[0] = preMatG; else m.visible = false; }
      camera.layers.set(1); renderer.render(scene, camera);
    } finally {
      camera.layers.mask = mask;
      for (let i = 0; i < preSw.length; i += 2) { preSw[i].material[0] = preSw[i + 1]; preSw[i].visible = true; }
      preSw.length = 0;
    }
  }
  // Pre-pass self-test, once per program pair (the main chunk programs change with weather / mirrors / water settings;
  // the greedy pair joins when greedy meshing is on): 700 random overlapping triangles per material in front of the camera,
  // at real world coordinates and over 0.3-60 blocks of depth, every material kind (leaves / plants, alpha-tested
  // texels, greedy repeats), into a 128x128 target with a 32-bit float depth buffer (finer than the game's, so any depth
  // difference shows). Drawn once normally and once as pre-pass + main pass with an EQUAL test, using the very materials
  // and programs of the game; the two images must match bit for bit. The read-back is asynchronous (fence + pixel buffer,
  // WebGL2), the pre-pass is simply off until the answer arrives. The pair the next rain / snow or clearing selects (WET
  // flipped) is tested straight after, on stand-in clones of the materials (same defines, so the same programs): a weather
  // change then finds its answer ready, and no read-back has to wait behind that frame's first draws with new programs
  // (measured: a read-back issued then blocked the main thread ~135 ms). A mismatch turns the pre-pass off for the
  // session (console warning); the picture is then the plain single-pass one.
  const PT_N = 128, pt = { res: new Map(), asked: new Set(), queue: [], alt: [], ver: '', key: '', job: null, broken: false, tries: 0, wait: 0,
    scene: null, rtA: null, rtB: null, mA: null, mG: null, clr: new THREE.Color(), state: 'untested' };
  const ptDefs = m => { let s = ''; for (const k in m.defines) s += k + m.defines[k] + ' '; return s; };
  function ptGeo(greedy, seed) {
    let s = seed >>> 0;
    const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const T = 700, n = T * 3, cs = new Float32Array(n * 3), UV = new Float32Array(n * 2), Lt = new Float32Array(n * 3), M = new Float32Array(n), Va = new Float32Array(n * 3), R = new Float32Array(n * 2);
    for (let t = 0; t < T; t++) {
      const d = 0.3 * Math.pow(200, rnd()), cx = (rnd() * 2 - 1) * d * 0.7, cy = (rnd() * 2 - 1) * d * 0.45, sz = d * (t & 1 ? 1.2 : 0.25);
      const mat = Math.floor(rnd() * 6), u0 = rnd() * 0.95, v0 = rnd() * 0.95, rep = greedy && rnd() < 0.5;
      for (let k = 0; k < 3; k++) {
        const i = t * 3 + k;
        cs[i * 3] = cx + (rnd() - 0.5) * sz; cs[i * 3 + 1] = cy + (rnd() - 0.5) * sz; cs[i * 3 + 2] = -(d + (rnd() - 0.5) * sz * 0.8);
        UV[i * 2] = u0 + rnd() * 0.05; UV[i * 2 + 1] = v0 + rnd() * 0.05;
        Lt[i * 3] = 0.5 + rnd() * 0.5; Lt[i * 3 + 1] = rnd(); Lt[i * 3 + 2] = rnd();
        M[i] = mat; Va[i * 3] = rnd(); Va[i * 3 + 1] = rnd(); Va[i * 3 + 2] = rnd();
        R[i * 2] = rep ? 1 + rnd() * 3 : -1; R[i * 2 + 1] = rep ? 1 + rnd() * 3 : -1;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aLight', new THREE.BufferAttribute(Lt, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(M, 1)); g.setAttribute('aVar', new THREE.BufferAttribute(Va, 3));
    if (greedy) g.setAttribute('aRep', new THREE.BufferAttribute(R, 2));
    g.userData.cs = cs;
    return g;
  }
  function ptPlace(mesh, camera) {   // camera-space triangles -> world positions (identity model matrix, like the chunks)
    const g = mesh.geometry, cs = g.userData.cs, a = g.attributes.position, P = a.array, e = camera.matrixWorld.elements;
    for (let i = 0; i < cs.length; i += 3) { const x = cs[i], y = cs[i + 1], z = cs[i + 2];
      P[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    a.needsUpdate = true;
  }
  // true when the pre-pass may be used with the current chunk programs (a pair that has passed its self-test); an unseen
  // pair is queued for testing, together with its weather twin
  function preAllowed() {
    if (pt.broken) return false;
    const greedy = !!S.greedyMesh, ver = matOpaque.version + ',' + matOpaqueG.version + (greedy ? 'g' : '');
    if (ver !== pt.ver) {
      pt.ver = ver; pt.key = ptKey(matOpaque, matOpaqueG, greedy);
      if (!pt.asked.has(pt.key)) {
        pt.asked.add(pt.key); pt.queue.unshift({ key: pt.key, A: matOpaque, G: matOpaqueG, greedy });
        const tw = m => { const c = m.clone(); c.uniforms = m.uniforms; c.defines = Object.assign({}, m.defines, { WET: 1 - m.defines.WET }); return c; };
        const A = tw(matOpaque), G = tw(matOpaqueG), k = ptKey(A, G, greedy);
        if (!pt.asked.has(k)) { pt.asked.add(k); pt.queue.push({ key: k, A, G, greedy, twin: true }); }
        else { A.dispose(); G.dispose(); }
      }
    }
    return pt.res.get(pt.key) === true;
  }
  const ptKey = (A, G, greedy) => ptDefs(A) + (greedy ? '| G ' + ptDefs(G) : '');
  function ptRun(scene, camera, j) {
    const r = renderer, gl = r.getContext(), wgl2 = r.capabilities.isWebGL2, A = j.A, G = j.G, key = j.key;
    preMats();
    if (!pt.scene) {
      const mkRT = () => { const t = new THREE.WebGLRenderTarget(PT_N, PT_N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
        t.depthTexture = new THREE.DepthTexture(PT_N, PT_N, wgl2 ? THREE.FloatType : undefined); return t; };
      pt.scene = new THREE.Scene(); pt.rtA = mkRT(); pt.rtB = mkRT();
      pt.mA = new THREE.Mesh(ptGeo(false, 0x5eed1), matOpaque); pt.mG = new THREE.Mesh(ptGeo(true, 0x5eed2), matOpaqueG);
      for (const m of [pt.mA, pt.mG]) { m.frustumCulled = false; m.matrixAutoUpdate = false; pt.scene.add(m); }
    }
    pt.scene.fog = scene.fog; pt.mG.visible = j.greedy;
    ptPlace(pt.mA, camera); if (j.greedy) ptPlace(pt.mG, camera);
    const ac = r.autoClear, cc = r.getClearColor(pt.clr).getHex(), ca = r.getClearAlpha();
    const st = [A.depthFunc, A.depthWrite, G.depthFunc, G.depthWrite];
    let pix = null;
    try {
      r.autoClear = true; r.setClearColor(0x01fe03, 7 / 255);
      pt.mA.material = A; pt.mG.material = G;
      r.setRenderTarget(pt.rtA); r.render(pt.scene, camera);                                   // reference: one ordinary pass
      pt.mA.material = preMat; pt.mG.material = preMatG;
      r.setRenderTarget(pt.rtB); r.render(pt.scene, camera);                                   // pre-pass (depth only)
      pt.mA.material = A; pt.mG.material = G;
      A.depthFunc = G.depthFunc = THREE.EqualDepth; A.depthWrite = G.depthWrite = false;
      r.autoClear = false; r.render(pt.scene, camera);                                         // main pass, exact depths only
      const N = PT_N * PT_N * 4;
      if (wgl2) {
        const buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, N * 2, gl.STREAM_READ);
        r.setRenderTarget(pt.rtA); gl.readPixels(0, 0, PT_N, PT_N, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        r.setRenderTarget(pt.rtB); gl.readPixels(0, 0, PT_N, PT_N, gl.RGBA, gl.UNSIGNED_BYTE, N);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        pt.job = { key, buf, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), age: 0 }; gl.flush();
      } else {
        pix = [new Uint8Array(N), new Uint8Array(N)];
        r.readRenderTargetPixels(pt.rtA, 0, 0, PT_N, PT_N, pix[0]); r.readRenderTargetPixels(pt.rtB, 0, 0, PT_N, PT_N, pix[1]);
      }
    } finally {
      [A.depthFunc, A.depthWrite, G.depthFunc, G.depthWrite] = st;
      pt.mA.material = matOpaque; pt.mG.material = matOpaqueG;   // the test meshes never hold a stand-in after a test
      r.autoClear = ac; r.setClearColor(cc, ca); r.setRenderTarget(rtScene);
      if (j.twin) {   // keep the stand-ins (they hold the twin programs for the coming weather change); drop older ones
        pt.alt.push(A, G); while (pt.alt.length > 4) pt.alt.shift().dispose();
      }
    }
    if (pix) ptJudge(key, pix[0], pix[1]);
  }
  function ptPoll() {
    const j = pt.job, gl = renderer.getContext();
    const s = gl.clientWaitSync(j.sync, 0, 0);
    if (s === gl.TIMEOUT_EXPIRED && ++j.age < 600) return;
    pt.job = null;
    let d = null;
    if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) {
      d = new Uint8Array(PT_N * PT_N * 8);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, j.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    gl.deleteSync(j.sync); gl.deleteBuffer(j.buf);
    if (d) ptJudge(j.key, d.subarray(0, PT_N * PT_N * 4), d.subarray(PT_N * PT_N * 4));
    else ptGiveUp(j.key, 'no read-back');
  }
  function ptGiveUp(key, why) {
    pt.broken = true; pt.state = 'failed';
    console.warn('[fx] depth pre-pass self-test failed (' + why + '): pre-pass disabled [' + key.trim() + ']');
  }
  function ptJudge(key, a, b) {
    let cov = 0, bad = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== 1 || a[i + 1] !== 254 || a[i + 2] !== 3 || a[i + 3] !== 7) cov++;
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) bad++;
    }
    if (bad) { ptGiveUp(key, bad + ' of ' + cov + ' covered px differ'); return; }
    if (cov < PT_N * PT_N * 0.1) {   // nothing meaningful drawn (atlas not filled yet?): try again a little later
      if (++pt.tries >= 5) ptGiveUp(key, 'inconclusive, ' + cov + ' px covered');
      else { pt.wait = 60; pt.asked.delete(key); if (key === pt.key) pt.ver = ''; }   // asked again while it is the current pair
      return;
    }
    pt.res.set(key, true); pt.state = 'passed';
    console.info('[fx] depth pre-pass self-test passed: ' + cov + ' px identical [' + key.trim() + ']');
  }
  function scenePass(scene, camera) {
    renderer.setRenderTarget(rtScene); renderer.clear();
    const want = typeof chunks !== 'undefined' && preOn(rtScene.width, rtScene.height), use = want && preAllowed();
    if (typeof RSTATS !== 'undefined') RSTATS.prepass = !want ? 'off' : use ? 'on' : pt.broken ? 'failed' : 'testing';
    if (use) {
      const ac = renderer.autoClear, d0 = matOpaque.depthWrite, d1 = matOpaqueG.depthWrite, f0 = matOpaque.depthFunc, f1 = matOpaqueG.depthFunc;
      renderer.autoClear = false;
      try {
        prepass(scene, camera);
        matOpaque.depthFunc = matOpaqueG.depthFunc = THREE.EqualDepth; matOpaque.depthWrite = matOpaqueG.depthWrite = false;   // depths already written
        renderer.render(scene, camera);
      } finally { renderer.autoClear = ac; matOpaque.depthWrite = d0; matOpaqueG.depthWrite = d1; matOpaque.depthFunc = f0; matOpaqueG.depthFunc = f1; }
    } else renderer.render(scene, camera);
    // a queued program pair: test it now, after the frame's own draw (the real materials have their programs by then).
    // A queued pair of the real materials whose defines have changed since is dropped (its own test was queued anew).
    if (want && pt.queue.length && !pt.broken && !pt.job && (pt.wait <= 0 || --pt.wait === 0)) {
      const j = pt.queue.shift();
      if (!j.twin && ptKey(j.A, j.G, j.greedy) !== j.key) pt.asked.delete(j.key);
      else try { ptRun(scene, camera, j); } catch (e) { ptGiveUp(j.key, String((e && e.message) || e)); }
    }
  }

  // A frame renders the world scene 3-6 times (shadow map + casters, mirrors, opaque, water, overlays) and nothing moves in
  // between, but three re-walks every object's matrices on each call: walk once here, then let the passes reuse it.
  function render(scene, camera, env) {
    scene.updateMatrixWorld();
    const au = scene.autoUpdate; scene.autoUpdate = false;
    try { renderFrame(scene, camera, env); } finally { scene.autoUpdate = au; }
  }
  function renderFrame(scene, camera, env) {
    const w = renderer.domElement.width, h = renderer.domElement.height;
    if (pt.job) ptPoll();   // first, before this frame queues any GPU work (the read-back is a sync call)
    ensure(w, h); combDefines();
    frame = (frame + 1) % 100000;
    const now = performance.now(), dt = lastT ? Math.min(0.25, (now - lastT) / 1000) : 0.016; lastT = now;
    if (shadowRT && env.lightStrength > 0.02) { renderShadows(scene, env.center, env.lightDir); chunkShared.uShadowOn.value = 1; }
    else { chunkShared.uShadowOn.value = 0; shValid = false; RSTATS.shadow = 'off'; }
    camera.layers.enableAll();
    camera.updateMatrixWorld(); cameraCut(camera);
    // mirrors / planar sea reflection: rendered (or reused from cache) with the un-jittered projection, before TAA jitter
    if (typeof MIRROR !== 'undefined') MIRROR.prepare(camera, true);
    chunkShared.uCaustics.value = ((S.waterHQ ?? false) || (S.caustics ?? true)) ? 1 : 0;
    // TAA: sub-pixel Halton(2,3) jitter on the projection for this frame only (restored before returning)
    const taaOn = S.taa ?? true;
    projSave.copy(camera.projectionMatrix); projInvSave.copy(camera.projectionMatrixInverse);
    if (taaOn) {
      const k = (frame % 8) + 1;
      jitM.makeTranslation((halton(k, 2) - 0.5) * 2 / w, (halton(k, 3) - 0.5) * 2 / h, 0);
      camera.projectionMatrix.premultiply(jitM); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    } else taaFresh = true;
    curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); curVPInv.copy(curVP).invert();
    const fancyWater = (S.waterHQ ?? false) || (S.waterFancy ?? true);
    const halfClouds = typeof skyDome !== 'undefined' && skyDome.visible && skyMat.uniforms.uClouds.value > 0.5;
    if (halfClouds) { cloudPass(camera, w, h); skyDome.material = skyTexMat; } else cloudMaskOk = false;
    if (fancyWater) {
      // 1) everything but water (layer 2) and late transparents (layer 7: rain, splashes, smoke...)
      camera.layers.enableAll(); camera.layers.disable(2); camera.layers.disable(7);
      scenePass(scene, camera);
      // 2) snapshot colour + linear depth for refraction / absorption / soft edges / underwater reflections
      //    (skipped with the water pass when no water section survived culling this frame - nothing would sample it)
      const waterOn = typeof RSTATS === 'undefined' || RSTATS.waterVis;
      const rc = U(sRefr); rc.tScene.value = rtScene.texture; rc.tDepth.value = rtScene.depthTexture; setVP(rc, camera);
      if (waterOn) {
        // only the part of the screen the water can sample (lakes / rivers often cover a small part of the view):
        // the 4K snapshot is a full read + write of the HDR frame (~0.1 ms) when copied whole
        const wr = env.underwater ? null : waterRect(camera, w, h);
        if (wr) { rtRefr.scissor.set(wr[0], wr[1], wr[2], wr[3]); rtRefr.scissorTest = true; }
        pass(sRefr, rtRefr); rtRefr.scissorTest = false;
      }
      // 3) water, composited by its own shader (no blending; writes depth so fog/SSR/TAA see the surface)
      const WU = matWater.uniforms;
      WU.tRefr.value = rtRefr.texture; WU.uRefrOn.value = 1; WU.uViewSize.value.set(w, h); WU.uProjM.value.copy(camera.projectionMatrix);
      const bl = matWater.blending, dw = matWater.depthWrite; matWater.blending = THREE.NoBlending; matWater.depthWrite = true;
      const ac0 = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(rtScene); camera.layers.set(2); if (waterOn) renderer.render(scene, camera);
      matWater.blending = bl; matWater.depthWrite = dw; WU.uRefrOn.value = 0;
      // 4) rain / particles / splash rings on top
      camera.layers.set(7); renderer.render(scene, camera);
      renderer.autoClear = ac0; camera.layers.enableAll();
    } else { camera.layers.enableAll(); scenePass(scene, camera); }
    if (halfClouds) { skyDome.material = skyMat; cloudMaskOk = true; }
    camera.updateMatrixWorld();

    // SSAO
    const ssao = S.ssao ?? true, halfRate = !!S.fxHalfRate;
    // half-rate: SSAO on even frames, SSGI and volumetrics on odd ones; the other frame reuses the previous result
    aoAge++; giAge++; volAge++;
    // noise seed of a half-rate effect: it only renders on every other frame, so step the seed per render (frame / 2) -
    // frame % n would only ever see the even (or odd) seeds and TAA would average half as many noise patterns
    seedHalf = halfRate;
    if (ssao && (!halfRate || aoAge > 1 || frame % 2 === 0)) {
      aoAge = 0; aoVP.copy(curVP);
      const u = U(sAO);
      u.tDepth.value = rtScene.depthTexture; u.uProj.value.copy(camera.projectionMatrix); setVP(u, camera);
      u.uTexel.value.set(1 / w, 1 / h); u.uFrame.value = noiseSeed(8); u.uRadius.value = S.ssaoRadius ?? 0.7;
      pass(sAO, rtAO1);
      const b = U(sAOBlur);
      b.tSrc.value = rtAO1.texture; b.uDir.value.set(1 / rtAO1.width, 0); pass(sAOBlur, rtAO2);
      b.tSrc.value = rtAO2.texture; b.uDir.value.set(0, 1 / rtAO1.height); pass(sAOBlur, rtAO1);
    }
    const time = (animNow() / 1000) % 3600;
    // screen-space reflections (half res)
    const wet = chunkShared.uWet?.value ?? 0;
    const ssrOn = (S.ssr ?? true) && !env.underwater;
    if (ssrOn) {
      const r = U(sSSR);
      r.tDepth.value = rtScene.depthTexture; r.tScene.value = rtScene.texture;
      r.uProj.value.copy(camera.projectionMatrix); setVP(r, camera); r.uViewInv.value.copy(camera.matrixWorld);
      r.uTexel.value.set(1 / w, 1 / h); r.uWet.value = wet; r.uWaveAmp.value = S.waterWaves ?? 1; r.uWaterY.value = (typeof SEA !== 'undefined' ? SEA : 32) + 0.9;
      r.uFrame.value = frame % 16; r.uTime.value = time;
      pass(sSSR, rtSSR);
    }
    // screen-space GI lite (half res, blurred)
    const giOn = S.ssgi ?? true;
    if (giOn && (!halfRate || giAge > 1 || frame % 2 === 1)) {
      giAge = 0; giVP.copy(curVP);
      const g = U(sGI);
      g.tDepth.value = rtScene.depthTexture; g.tScene.value = rtScene.texture;
      g.uProj.value.copy(camera.projectionMatrix); setVP(g, camera);
      g.uTexel.value.set(1 / w, 1 / h); g.uFrame.value = noiseSeed(8);
      pass(sGI, rtGI1);
      const b = U(sBlur);
      // 3 full-res pixels per blur step, as the original half-res blur (1.5 texels there)
      b.tSrc.value = rtGI1.texture; b.uDir.value.set(3 / w, 0); pass(sBlur, rtGI2);
      b.tSrc.value = rtGI2.texture; b.uDir.value.set(0, 3 / h); pass(sBlur, rtGI1);
    }
    // combine -> linear HDR
    const c = U(sComb);
    c.tSSR.value = rtSSR.texture; c.uSSR.value = ssrOn ? (S.ssrStrength ?? 1.0) : 0;
    c.tGI.value = rtGI1.texture; c.uGI.value = giOn ? (S.ssgiStrength ?? 0.6) : 0; c.uTime.value = time;
    c.tScene.value = rtScene.texture; c.tDepth.value = rtScene.depthTexture; c.tAO.value = rtAO1.texture;
    c.uAO.value = ssao ? (S.ssaoStrength ?? 0.85) : 0;
    c.uProjInv.value.copy(camera.projectionMatrixInverse); c.uViewInv.value.copy(camera.matrixWorld);
    c.uLightDir.value.copy(env.lightDir);
    c.uHazeCol.value.copy(env.rayCol).multiplyScalar(Math.max(0.05, env.lightStrength));
    { const hc = chunkShared.uSkyHor.value; c.uSkyHor.value.setRGB(hc.r, hc.g, hc.b).convertSRGBToLinear(); { const sh = c.uSkyHor.value, sl = sh.r * 0.2126 + sh.g * 0.7152 + sh.b * 0.0722; sh.setRGB(Math.max(0, sl + (sh.r - sl) * 1.3) * 0.92, Math.max(0, sl + (sh.g - sl) * 1.3) * 0.97, Math.max(0, sl + (sh.b - sl) * 1.3) * 1.05); }
      // caves / enclosed spaces: no outdoor haze or height fog (sky light at the eye, smoothed)
      let open = 1; try { const cp = camera.position; open = typeof softSky === 'function' ? softSky(Math.floor(cp.x), Math.floor(cp.y), Math.floor(cp.z)) : (skyAt(Math.floor(cp.x), Math.floor(cp.y), Math.floor(cp.z)) ? 1 : 0); if (typeof heightAt === 'function' && cp.y > heightAt(Math.floor(cp.x), Math.floor(cp.z)) - 1) open = 1; } catch (e) {}
      openS += ((+open || 0) - openS) * Math.min(1, dt * 2); c.uOpen.value = Math.max(0, Math.min(1, openS)); }
    c.uHaze.value = S.haze ?? 0.6; c.uUnderwater.value = env.underwater ? 1 : 0;
    { const fy = (typeof SEA !== 'undefined' ? SEA : 32) + (S.fogHeight ?? 6);
      c.uFog.value = S.fog ?? 0.35; c.uFogY.value = fy;
      c.uFogH.value = Math.exp(-Math.min(200, Math.max(0, camera.position.y - fy)) * 0.08);
      const n = camera.near, fa = camera.far; c.uLin.value.set(n + fa, fa - n, 2 * n * fa); }
    c.uVol.value = (S.volumetric ?? true) ? 1 : 0; c.uShadowOn.value = chunkShared.uShadowOn.value;
    // volumetrics in their own half-res pass when "low-res" or "half-rate" effects are on
    const volSep = c.uVol.value > 0 && c.uShadowOn.value > 0.5 && (S.fog ?? 0.35) > 0 && !env.underwater && (S.fxLowRes || halfRate) && shadowRT;
    c.uVolTex.value = volSep ? 1 : 0; c.tVolT.value = rtVol.texture;
    if (volSep && (!halfRate || volAge > 1 || frame % 2 === 1)) {
      volAge = 0; volVP.copy(curVP);
      const vu = U(sVol);
      vu.tDepth.value = rtScene.depthTexture; vu.tShadow.value = shadowRT.depthTexture; vu.uShadowMat.value.copy(chunkShared.uShadowMat.value);
      vu.uProjInv.value.copy(camera.projectionMatrixInverse); vu.uViewInv.value.copy(camera.matrixWorld);
      vu.uFogY.value = (typeof SEA !== 'undefined' ? SEA : 32) + (S.fogHeight ?? 6); vu.uFrame.value = noiseSeed(16);
      pass(sVol, rtVol);
    }
    c.tShadow.value = shadowRT ? shadowRT.depthTexture : null; c.uShadowMat.value.copy(chunkShared.uShadowMat.value); c.uFrame.value = frame % 16;
    const Wx = typeof WEATHER !== 'undefined' ? WEATHER : null, sunK = env.isSun ? Math.min(1, env.lightStrength * 2) : 0;
    c.uProj.value.copy(camera.projectionMatrix); c.uViewMat.value.copy(camera.matrixWorldInverse);
    c.uCloudSh.value = (S.cloudShadows ?? true) && S.clouds !== false ? sunK : 0;
    c.uCover.value = Math.max(0.3, Math.min(0.9, 0.35 + (+(Wx?.cloudCover) || 0) * 0.55)); c.uDrift.value = time;
    c.uContact.value = (S.contactShadows ?? true) ? sunK : 0;
    c.uStale.value.set(ssao ? reproj(aoVP, c.uAOR.value) : 0, giOn ? reproj(giVP, c.uGIR.value) : 0, volSep ? reproj(volVP, c.uVolR.value) : 0);
    pass(sComb, rtLin);
    let hdr = rtLin;
    if (taaOn) {
      const t = U(sTAA), histRT = taaRT[taaIdx], outRT = taaRT[1 - taaIdx];
      t.tCur.value = rtLin.texture; t.tHist.value = histRT.texture; t.tDepth.value = rtScene.depthTexture;
      t.uReproj.value.copy(prevVP).multiply(camera.matrixWorld).multiply(projInvSave);
      t.uTexel.value.set(1 / w, 1 / h); t.uFresh.value = taaFresh || !havePrev ? 1 : 0;
      pass(sTAA, outRT); taaIdx = 1 - taaIdx; taaFresh = false; hdr = outRT;
    }

    // sun screen position + 1x1 probe (focus distance, sun visibility)
    const sp = tmpV.copy(camera.position).addScaledVector(env.lightDir, 400).project(camera);
    camera.getWorldDirection(fwd);
    const facing = fwd.dot(env.lightDir);
    const sunUV = [sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5];
    const sunOn = !env.noSun && facing > 0 && sp.z < 1 && Math.abs(sp.x) < 1.1 && Math.abs(sp.y) < 1.1 && !env.underwater;
    {
      const pr = U(sProbe), prev = probeRT[probeIdx], next = probeRT[1 - probeIdx];
      pr.tDepth.value = rtScene.depthTexture; pr.tPrev.value = prev.texture; setVP(pr, camera);
      pr.uSun.value.set(sunUV[0], sunUV[1]); pr.uSunOn.value = sunOn ? 1 : 0; pr.uAspect.value = w / h;
      pr.uRate.value = probeFresh ? 1 : 1 - Math.exp(-dt * 3.0); probeFresh = false;
      pass(sProbe, next); probeIdx = 1 - probeIdx;
    }
    // depth of field + camera motion blur
    const dofOn = (S.dof ?? false) && !env.underwater, mbOn = S.motionBlur ?? false;
    let linTex = hdr.texture;
    if (dofOn || (mbOn && havePrev)) {
      if (dofOn) {
        const d = U(sDof); d.tSrc.value = hdr.texture; d.tDepth.value = rtScene.depthTexture; d.tProbe.value = probeRT[probeIdx].texture;
        setVP(d, camera); d.uTexel.value.set(1 / rtDof.width, 1 / rtDof.height);
        d.uFocus.value = +S.dofFocus || 0; d.uBokeh.value = S.bokehShape === 'hex' ? 1 : S.bokehShape === 'star' ? 2 : 0; d.uBoost.value = S.bokehBoost ?? 1;
        pass(sDof, rtDof);
      }
      const po = U(sPost);
      po.tSrc.value = hdr.texture; po.tDof.value = rtDof.texture; po.tDepth.value = rtScene.depthTexture; po.tProbe.value = probeRT[probeIdx].texture;
      po.uProjInv.value.copy(camera.projectionMatrixInverse); setVP(po, camera); po.uViewInv.value.copy(camera.matrixWorld); po.uPrevVP.value.copy(prevVP);
      po.uFocus.value = +S.dofFocus || 0;
      po.uDof.value = dofOn ? (S.dofStrength ?? 1.0) : 0;
      po.uMB.value = mbOn && havePrev ? (S.motionBlurStrength ?? 0.5) * Math.min(2, (1 / 60) / Math.max(dt, 1e-3)) : 0;
      po.uFrame.value = frame % 64;
      pass(sPost, rtPost); linTex = rtPost.texture;
    }

    // clarity: half-res separable blur of the HDR image. Rebuilt every frame, also on half-rate presets: it and bloom cover the
    // sky too, and where something enters the view (screen edge, a close block sliding past) a reused copy has nothing to
    // reproject from - bright sky glow / blur showed on the newcomer for a frame. Both are cheap (~0.1 ms together at 4K).
    const clarity = S.clarity ?? 0.3;
    clarAge++;
    if (clarity > 0) {
      clarAge = 0; clarVP.copy(curVP);
      const b = U(sBlur);
      b.tSrc.value = linTex; b.uDir.value.set(2 / w, 0); pass(sBlur, rtClar1);
      b.tSrc.value = rtClar1.texture; b.uDir.value.set(0, 2 / h); pass(sBlur, rtClar2);
    }
    // bloom mip chain (a wide, soft glow), every frame - see clarity above
    const bloomOn = S.bloom && bloomDown.length > 1;
    bloomAge++;
    if (bloomOn) {
      bloomAge = 0; bloomVP.copy(curVP);
      const p = U(sPre); p.tSrc.value = hdr.texture; p.uTexel.value.set(1 / w, 1 / h);
      p.uThresh.value = S.bloomThreshold ?? 1.0; p.uKnee.value = 0.5;
      pass(sPre, bloomDown[0]);
      const d = U(sDown);
      for (let i = 1; i < bloomDown.length; i++) {
        d.tSrc.value = bloomDown[i - 1].texture; d.uTexel.value.set(1 / bloomDown[i - 1].width, 1 / bloomDown[i - 1].height);
        pass(sDown, bloomDown[i]);
      }
      const up = U(sUp), n = bloomDown.length;
      let src = bloomDown[n - 1];
      for (let i = n - 2; i >= 0; i--) {
        up.tSrc.value = src.texture; up.tBase.value = bloomDown[i].texture;
        up.uTexel.value.set(0.5 / src.width, 0.5 / src.height); up.uScatter.value = 0.7;
        pass(sUp, bloomUp[i]); src = bloomUp[i];
      }
      if (S.anamorphic !== false && rtStreak1) {
        const st = U(sStreak);
        st.tSrc.value = bloomUp[0].texture; st.uDir.value.set(3 / rtStreak1.width, 0); pass(sStreak, rtStreak1);
        st.tSrc.value = rtStreak1.texture; st.uDir.value.set(6 / rtStreak2.width, 0); pass(sStreak, rtStreak2);
      }
    }

    // god rays
    const rays = S.godrays && !env.noSun && facing > 0 && !env.underwater ? Math.min(1, facing * 1.5) * (env.isSun ? 0.9 : 0.35) : 0;
    if (rays > 0) {
      if ((raysAge++ & 1) === 0) {   // 30 Hz is plenty for a soft screen-space glow
        raysVP.copy(curVP);
        const r = U(sRays); r.tDepth.value = rtScene.depthTexture; r.uSunPos.value.set(sunUV[0], sunUV[1]);
        r.uAspect.value = w / h; r.uFrame.value = frame % 64;
        pass(sRays, rtR1);
        const b = U(sBlur);
        b.tSrc.value = rtR1.texture; b.uDir.value.set(1 / w, 0); pass(sBlur, rtR2);
        b.tSrc.value = rtR2.texture; b.uDir.value.set(0, 1 / h); pass(sBlur, rtR1);
      }
    } else raysAge = 0;

    // auto exposure
    const auto = S.autoExposure ?? true;
    if (auto && (expAge++ % 3 === 0 || adaptFresh)) {   // exposure adapts over seconds: 20 Hz is indistinguishable
      const l = U(sLum); l.tSrc.value = hdr.texture; l.uTexel.value.set(1 / w, 1 / h); pass(sLum, lumRT[0]);
      const rd = U(sRed);
      for (let i = 1; i < 4; i++) { rd.tSrc.value = lumRT[i - 1].texture; rd.uTexel.value.set(1 / lumRT[i - 1].width, 1 / lumRT[i - 1].height); pass(sRed, lumRT[i]); }
      const a = U(sAdapt), prev = adaptRT[adaptIdx], next = adaptRT[1 - adaptIdx];
      a.tCur.value = lumRT[3].texture; a.tPrev.value = prev.texture;
      a.uRate.value = adaptFresh ? 1 : 1 - Math.exp(-dt * 1.6 * 3);
      adaptFresh = false;
      pass(sAdapt, next); adaptIdx = 1 - adaptIdx;
    } else if (!auto) adaptFresh = true;

    const f = U(sFinal);
    f.tLin.value = linTex; f.tBloom.value = bloomOn ? bloomUp[0].texture : rtLin.texture; f.uBloom.value = bloomOn ? (S.bloomStrength ?? 0.5) : 0;
    f.tStreak.value = bloomOn && rtStreak2 ? rtStreak2.texture : rtLin.texture;
    f.uStreak.value = bloomOn && S.anamorphic !== false ? (S.anamorphicStrength ?? 0.28) : 0;
    f.uHalation.value = bloomOn && (S.halation ?? true) ? (S.halationStrength ?? 0.32) : 0;
    f.uDirt.value = bloomOn && (S.lensDirt ?? true) ? (S.lensDirtStrength ?? 0.5) : 0;
    f.tRays.value = rtR1.texture; f.uRays.value = rays * 1.2; f.uRayCol.value.copy(env.rayCol);
    f.tAdapt.value = adaptRT[adaptIdx].texture; f.uAuto.value = auto ? 1 : 0;
    f.uUnderwater.value = env.underwater ? 1 : 0; const W = typeof WEATHER !== 'undefined' ? WEATHER : null;
    const flash = Math.max(0, Math.min(1, +(W?.flash) || 0)), rain = Math.max(0, Math.min(1, +(W?.rain) || 0));
    f.uExposure.value = (S.exposure ?? 1.35) * (1 + flash * 2.5);
    f.tProbe.value = probeRT[probeIdx].texture; f.uFlare.value = (S.lensFlare ?? true) && sunOn ? (env.isSun ? 1 : 0.3) * Math.min(1, facing * 2) : 0;
    f.uSunPos.value.set(sunUV[0], sunUV[1]); f.uAspect.value = w / h;
    f.uRain.value = (S.lensDrops ?? true) && !env.underwater ? rain : 0; f.uTime.value = time;
    f.uCA.value = (S.chromatic ?? true) ? 1 : 0; f.uGrain.value = (S.grain ?? true) ? 1 : 0; f.uFrame.value = frame;
    const fxaa = (S.fxaa ?? true) && !taaOn;
    const tmMap = { aces: 0, agx: 1, filmic: 2 }; f.uTonemap.value = tmMap[S.tonemap ?? 'agx'] ?? 1;
    const gr = GRADES[S.grade ?? 'natural'] || GRADES.natural;
    f.uTintLo.value.fromArray(gr.lo); f.uTintHi.value.fromArray(gr.hi); f.uSat.value = gr.sat; f.uCon.value = gr.con; f.uLift.value = gr.lift;
    f.uSatU.value = S.saturation ?? 1; f.uConU.value = S.contrast ?? 0; f.uVig.value = S.vignette ?? 1;
    const night = env.underwater || env.noSun ? 0 : env.isSun ? Math.max(0, Math.min(1, 1 - env.lightStrength * 4)) : 1;
    f.uPurk.value = (S.purkinje ?? true) ? night * (S.purkinjeStrength ?? 0.7) : 0;
    f.uSharp.value = taaOn ? (S.taaSharpen ?? 0.25) : 0; f.uTexel.value.set(1 / w, 1 / h);
    f.tDepth.value = rtScene.depthTexture; f.tClar.value = rtClar2.texture; f.uClarity.value = clarity > 0 ? clarity : 0;
    f.uStale.value.set(clarity > 0 ? reproj(clarVP, f.uClarR.value) : 0, bloomOn ? reproj(bloomVP, f.uBloomR.value) : 0, rays > 0 ? reproj(raysVP, f.uRaysR.value) : 0);
    f.uNear.value = camera.near; f.uFar.value = camera.far;
    const sunHi = env.isSun ? Math.max(0, Math.min(1, (env.lightDir.y - 0.5) * 2.5)) * Math.min(1, env.lightStrength * 1.5) : 0;
    f.uGlare.value = (S.sunGlare ?? true) && sunOn && env.isSun ? Math.min(1, facing * 1.5) * Math.min(1, env.lightStrength * 2) : 0;
    const P = typeof player !== 'undefined' ? player : null;
    f.uHurt.value = (S.hurtPulse ?? true) && P ? Math.max(0, Math.min(1, (+P.hurtFlash || 0) / 0.35)) : 0;
    f.uWetFx.value = env.underwater ? 0 : rain * 0.8;
    f.uSnowFx.value = env.underwater ? 0 : Math.max(0, Math.min(1, +(W?.snow) || 0)) * sunHi;
    // FXAA is only used when TAA is off; otherwise the pass would just copy the frame to the screen again
    if (fxaa) {
      pass(sFinal, rtLDR);
      const x = U(sFXAA); x.tSrc.value = rtLDR.texture; x.uTexel.value.set(1 / w, 1 / h); x.uOn.value = 1;
      pass(sFXAA, null);
    } else pass(sFinal, null);
    camera.projectionMatrix.copy(projSave); camera.projectionMatrixInverse.copy(projInvSave);
    camera.updateMatrixWorld();
    prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); havePrev = true;
  }
  // sky variants for the shader warm-up (main.js SHWARM): created on first use otherwise
  function skyMats() { if (!skyPassMat) { skyPassMat = SKY.createVariant(skyMat, 'pass'); skyTexMat = SKY.createVariant(skyMat, 'tex'); }
    const night = skyTexMat.clone(); night.defines.NIGHTSKY = 1 - skyTexMat.defines.NIGHTSKY;
    return [skyPassMat, skyTexMat, night]; }
  return { init, render, passMats, skyMats, combDefines,
    get prepassTest() { return { state: pt.state, passed: [...pt.res.keys()], pending: !!pt.job || pt.queue.length > 0, retries: pt.tries }; } };
})();
