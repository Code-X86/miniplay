'use strict';
// ================= DIMENSION SKY =================
// Sky dome for the Nether (swirling haze) and the End (dark violet starfield). The dimension's look (fog / sky colours)
// comes from the game's DIM_ENV entry, handed over each frame by ENGINE.renderFrame.
// ---- sky dome for the Nether (swirling haze) and the End (dark violet starfield)
const dimSkyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  uniforms: { uDim: { value: 1 }, uTime: { value: 0 }, uFog: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
uniform float uDim; uniform float uTime; uniform vec3 uFog; uniform vec3 uTop; uniform vec3 uHor; varying vec3 vDir;
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  vec3 d = normalize(vDir);
  vec3 col;
  if (uDim < 1.5) {
    float n = vn(d * 3.0 + vec3(uTime * 0.02, -uTime * 0.013, 0.0)) * 0.6 + vn(d * 7.0 - vec3(0.0, uTime * 0.03, uTime * 0.02)) * 0.4;
    col = uFog * (0.82 + 0.35 * n);
    col += vec3(0.10, 0.02, 0.0) * smoothstep(0.0, -0.8, d.y);        // lava glow from below
  } else {
    col = mix(uHor, uTop, pow(max(d.y, 0.0), 0.6));
    col = mix(col, uHor * 0.6, smoothstep(0.0, -0.6, d.y));
    float neb = vn(d * 2.5 + 7.0) * 0.65 + vn(d * 6.0) * 0.35;
    col += vec3(0.10, 0.04, 0.14) * smoothstep(0.55, 0.85, neb);
    vec3 g = floor(d * 180.0); float s = h3(g);
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 60.0);
    col += vec3(0.85, 0.8, 1.0) * step(0.9965, s) * tw * smoothstep(-0.2, 0.2, d.y);
  }
  gl_FragColor = vec4(col, 1.0);
}` });
dimSkyMat.depthTest = true;   // drawn after the terrain, so only pixels that can show sky run the haze/star shader
const dimSky = new THREE.Mesh(new THREE.SphereGeometry(470, 32, 16), dimSkyMat);
dimSky.renderOrder = 900; dimSky.frustumCulled = false; dimSky.layers.set(3); dimSky.visible = false; scene.add(dimSky);
// dim: 0 overworld, 1 nether, 2 end; E: that dimension's environment (game/dimension.js DIM_ENV) or null in the overworld
function dimSkyFrame(cam, now, dim, E) {
  dimSky.visible = !!E; if (!E) return;
  dimSky.position.copy(cam);
  const u = dimSkyMat.uniforms; u.uDim.value = dim; u.uTime.value = now / 1000; u.uFog.value.copy(E.fog); u.uTop.value.copy(E.skyTop); u.uHor.value.copy(E.skyHor);
}
