'use strict';
// ================= ENGINE: WebGL2 renderer =================
(() => {
  const { Vector2, Matrix4, Color, Sphere, Frustum, Vector3 } = THREE;

  // ---------- shader sources ----------
  const CHUNKS = {
    fog_pars_vertex: '#ifdef USE_FOG\nvarying float vFogDepth;\n#endif',
    fog_vertex: '#ifdef USE_FOG\nvFogDepth = -mvPosition.z;\n#endif',
    fog_pars_fragment: '#ifdef USE_FOG\nuniform vec3 fogColor;\nuniform float fogNear;\nuniform float fogFar;\nvarying float vFogDepth;\n#endif',
    fog_fragment: '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth));\n#endif',
    tonemapping_fragment: '',
    encodings_fragment: '',
  };
  const resolveIncludes = source => source.replace(/^[ \t]*#include +<(\w+)>/gm, (m, name) => {
    if (CHUNKS[name] === undefined) throw new Error('unknown shader include ' + name);
    return CHUNKS[name];
  });

  const VERTEX_HEAD = `
#define attribute in
#define varying out
#define texture2D texture
precision highp float;
precision highp int;
precision highp sampler2D;
`;
  const VERTEX_DECL = `
uniform mat4 modelMatrix;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat3 normalMatrix;
uniform vec3 cameraPosition;
uniform bool isOrthographic;
#ifdef USE_INSTANCING
attribute mat4 instanceMatrix;
#endif
#ifdef USE_INSTANCING_COLOR
attribute vec3 instanceColor;
#endif
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
#ifdef USE_COLOR
attribute vec3 color;
#endif
`;
  const FRAGMENT_HEAD = `
#define varying in
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define gl_FragDepthEXT gl_FragDepth
#define texture2D texture
#define textureCube texture
#define texture2DProj textureProj
#define texture2DLodEXT textureLod
#define texture2DProjLodEXT textureProjLod
#define texture2DGradEXT textureGrad
precision highp float;
precision highp int;
precision highp sampler2D;
`;
  const FRAGMENT_DECL = `
uniform mat4 viewMatrix;
uniform vec3 cameraPosition;
uniform bool isOrthographic;
`;

  const MESH_VS = `
#ifdef USE_MAP
uniform mat3 uvTransform;
varying vec2 vUv;
#endif
varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
#ifdef USE_MAP
  vUv = (uvTransform * vec3(uv, 1.0)).xy;
#endif
  vColor = vec3(1.0);
#ifdef USE_COLOR
  vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
#endif
  vec4 mvPosition = vec4(position, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
  const MESH_FS = `
uniform vec3 diffuse;
uniform float opacity;
#ifdef USE_MAP
uniform sampler2D map;
varying vec2 vUv;
#endif
varying vec3 vColor;
#include <fog_pars_fragment>
void main() {
  vec4 c = vec4(diffuse, opacity);
#ifdef USE_MAP
  c *= texture2D(map, vUv);
#endif
  c.rgb *= vColor;
#ifdef ALPHATEST
  if (c.a < ALPHATEST) discard;
#endif
  gl_FragColor = c;
#include <fog_fragment>
}`;
  const SPRITE_VS = `
uniform float rotation;
uniform vec2 center;
#ifdef USE_MAP
uniform mat3 uvTransform;
varying vec2 vUv;
#endif
#include <fog_pars_vertex>
void main() {
#ifdef USE_MAP
  vUv = (uvTransform * vec3(uv, 1.0)).xy;
#endif
  vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 scale = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
#ifndef USE_SIZEATTENUATION
  if (!isOrthographic) scale *= -mvPosition.z;
#endif
  vec2 p = (position.xy - (center - vec2(0.5))) * scale;
  mvPosition.xy += vec2(cos(rotation) * p.x - sin(rotation) * p.y, sin(rotation) * p.x + cos(rotation) * p.y);
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
  const SPRITE_FS = MESH_FS.replace('varying vec3 vColor;\n', '').replace('  c.rgb *= vColor;\n', '');
  const POINTS_VS = `
uniform float size;
uniform float scale;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = size;
#ifdef USE_SIZEATTENUATION
  if (!isOrthographic) gl_PointSize *= scale / -mvPosition.z;
#endif
#include <fog_vertex>
}`;
  const POINTS_FS = `
uniform vec3 diffuse;
uniform float opacity;
#ifdef USE_MAP
uniform sampler2D map;
#endif
#include <fog_pars_fragment>
void main() {
  vec4 c = vec4(diffuse, opacity);
#ifdef USE_MAP
  c *= texture2D(map, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
#endif
#ifdef ALPHATEST
  if (c.a < ALPHATEST) discard;
#endif
  gl_FragColor = c;
#include <fog_fragment>
}`;

  const BUILTIN = new Set(['modelMatrix', 'modelViewMatrix', 'projectionMatrix', 'viewMatrix', 'normalMatrix', 'cameraPosition', 'isOrthographic']);

  // remembers what a uniform holds; true when nothing needs sending
  function unchanged(u, data) {
    let last = u.last;
    const n = data.length;
    if (last === null) { u.last = last = new Array(n); for (let i = 0; i < n; i++) last[i] = data[i]; return false; }
    let i = 0;
    while (i < n && last[i] === data[i]) i++;
    if (i === n) return true;
    for (; i < n; i++) last[i] = data[i];
    return false;
  }

  const mirrored = e => e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]) < 0;

  const BOX_VS = `
uniform mat4 viewProjection;
uniform vec3 boxCenter;
uniform vec3 boxHalf;
attribute vec3 position;
void main() { gl_Position = viewProjection * vec4(boxCenter + position * boxHalf, 1.0); }`;
  const BOX_FS = 'void main() { gl_FragColor = vec4(1.0); }';
  const BOX_STATE = { blending: 0, transparent: false, depthTest: true, depthWrite: false, colorWrite: false, depthFunc: 3, side: 2, polygonOffset: false };
  // how often an object that is currently visible gets tested again, in views
  const RETEST = 4;

  class WebGLRenderer {
    constructor(parameters = {}) {
      const canvas = parameters.canvas || document.createElement('canvas');
      canvas.style.display = 'block';
      const gl = canvas.getContext('webgl2', {
        alpha: false, depth: true, stencil: true, antialias: parameters.antialias === true, premultipliedAlpha: true,
        preserveDrawingBuffer: parameters.preserveDrawingBuffer === true, powerPreference: parameters.powerPreference || 'default',
      });
      if (!gl) throw new Error('This browser does not support WebGL2');
      gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('OES_texture_float_linear');
      this.domElement = canvas;
      this.gl = gl;
      this.autoClear = true; this.autoClearColor = true; this.autoClearDepth = true; this.autoClearStencil = true;
      this.sortObjects = true;
      this.pixelRatio = 1;
      this.width = canvas.width; this.height = canvas.height;
      this.clearColor = new Color(0x000000); this.clearAlpha = 1;
      this.target = null;
      this.renderId = 0;
      this.bufferEpoch = 0;
      this.programs = new Map();
      this.store = new WeakMap();
      this.attributeBuffers = new WeakMap();
      // objects with an occlusionBox are skipped, for this camera only, while the depth buffer hides that box
      this.occlusionCamera = null;
      this.occlusionScene = null;
      this.occlusionStats = { tested: 0, changes: 0 };
      this.occlusionRegions = [];
      this.queries = []; this.boxes = null;
      this.state = { buffers: { depth: { setMask: v => this.setDepthWrite(v) } } };
      this.properties = { get: o => this.props(o) };
      this.capabilities = {
        isWebGL2: true, precision: 'highp', maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        maxTextures: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), getMaxAnisotropy: () => 1,
      };
      // errors are always reported; the game's off-thread shader warm-up is specific to Three.js and stays disabled
      this.debug = Object.defineProperty({}, 'checkShaderErrors', { get: () => true, set: () => {} });
      const info = this.info = {
        autoReset: true, programs: [],
        render: { frame: 0, calls: 0, triangles: 0, points: 0, lines: 0 },
        memory: { geometries: 0, textures: 0 },
        reset() { const r = info.render; r.frame++; r.calls = r.triangles = r.points = r.lines = 0; },
      };
      this.cache = {};
      this.bound = [];
      this.emptyTexture = this.solidTexture();
      this.opaque = []; this.transparent = []; this.pool = []; this.used = 0;
      this.projScreen = new Matrix4(); this.frustum = new Frustum(); this.sphere = new Sphere(); this.point = new Vector3();
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.DEPTH_TEST);
    }

    props(object) {
      let p = this.store.get(object);
      if (!p) this.store.set(object, p = {});
      return p;
    }
    solidTexture() {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      return t;
    }

    // ---------- canvas, targets, clearing ----------
    getContext() { return this.gl; }
    getPixelRatio() { return this.pixelRatio; }
    setPixelRatio(r) { if (r === undefined) return; this.pixelRatio = r; this.setSize(this.width, this.height, false); }
    getSize(v) { return v.set(this.width, this.height); }
    getDrawingBufferSize(v) { return v.set(this.width * this.pixelRatio, this.height * this.pixelRatio).set(Math.floor(this.width * this.pixelRatio), Math.floor(this.height * this.pixelRatio)); }
    setSize(width, height, updateStyle) {
      this.width = width; this.height = height;
      this.domElement.width = Math.floor(width * this.pixelRatio);
      this.domElement.height = Math.floor(height * this.pixelRatio);
      if (updateStyle !== false) { this.domElement.style.width = width + 'px'; this.domElement.style.height = height + 'px'; }
      if (this.target === null) this.gl.viewport(0, 0, this.domElement.width, this.domElement.height);
    }
    setClearColor(color, alpha) { this.clearColor.set(color); this.clearAlpha = alpha !== undefined ? alpha : 1; }
    getClearColor(target) { return target.copy(this.clearColor); }
    getClearAlpha() { return this.clearAlpha; }
    getRenderTarget() { return this.target; }
    setRenderTarget(target) {
      const gl = this.gl;
      this.target = target || null;
      if (this.target) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.setupTarget(target));
        const v = target.viewport;
        gl.viewport(v.x, v.y, v.z, v.w);
        const s = target.scissor;
        gl.scissor(s.x, s.y, s.z, s.w);
        this.toggle('scissor', gl.SCISSOR_TEST, target.scissorTest);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.domElement.width, this.domElement.height);
        this.toggle('scissor', gl.SCISSOR_TEST, false);
      }
    }
    clearWith(color, alpha, wantColor = true, wantDepth = true, wantStencil = true) {
      const gl = this.gl;
      let bits = 0;
      if (wantColor) { this.setColorWrite(true); gl.clearColor(color.r, color.g, color.b, alpha); bits |= gl.COLOR_BUFFER_BIT; }
      if (wantDepth) { this.setDepthWrite(true); bits |= gl.DEPTH_BUFFER_BIT; }
      if (wantStencil) bits |= gl.STENCIL_BUFFER_BIT;
      gl.clear(bits);
    }
    clear(color, depth, stencil) { this.clearWith(this.clearColor, this.clearAlpha, color !== false, depth !== false, stencil !== false); }
    clearDepth() { this.clear(false, true, false); }
    readRenderTargetPixels(target, x, y, width, height, buffer) {
      const gl = this.gl, previous = this.target;
      this.setRenderTarget(target);
      const type = buffer instanceof Float32Array ? gl.FLOAT : buffer instanceof Uint16Array ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      gl.readPixels(x, y, width, height, gl.RGBA, type, buffer);
      this.setRenderTarget(previous);
    }

    // ---------- GPU state ----------
    toggle(key, capability, on) {
      if (this.cache[key] === on) return;
      this.cache[key] = on;
      if (on) this.gl.enable(capability); else this.gl.disable(capability);
    }
    setDepthWrite(v) { if (this.cache.depthWrite !== v) { this.cache.depthWrite = v; this.gl.depthMask(v); } }
    setColorWrite(v) { if (this.cache.colorWrite !== v) { this.cache.colorWrite = v; this.gl.colorMask(v, v, v, v); } }
    setMaterialState(m, flip) {
      const gl = this.gl, cache = this.cache;
      const blending = m.blending === THREE.NormalBlending && m.transparent === false ? THREE.NoBlending : m.blending;
      this.toggle('blend', gl.BLEND, blending !== THREE.NoBlending);
      if (blending !== THREE.NoBlending && cache.blending !== blending) {
        cache.blending = blending;
        if (blending === THREE.AdditiveBlending) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      this.toggle('depthTest', gl.DEPTH_TEST, m.depthTest);
      this.setDepthWrite(m.depthWrite);
      this.setColorWrite(m.colorWrite);
      if (cache.depthFunc !== m.depthFunc) {
        cache.depthFunc = m.depthFunc;
        gl.depthFunc([gl.NEVER, gl.ALWAYS, gl.LESS, gl.LEQUAL, gl.EQUAL, gl.GEQUAL, gl.GREATER, gl.NOTEQUAL][m.depthFunc]);
      }
      this.toggle('cull', gl.CULL_FACE, m.side !== THREE.DoubleSide);
      let front = m.side === THREE.BackSide;
      if (flip) front = !front;
      if (cache.frontCW !== front) { cache.frontCW = front; gl.frontFace(front ? gl.CW : gl.CCW); }
      this.toggle('offset', gl.POLYGON_OFFSET_FILL, m.polygonOffset);
      if (m.polygonOffset) gl.polygonOffset(m.polygonOffsetFactor, m.polygonOffsetUnits);
    }

    // ---------- programs ----------
    getProgram(material, object, scene) {
      const mp = this.props(material);
      const instanced = object.isInstancedMesh === true;
      const flags = (instanced ? 1 : 0) | (instanced && object.instanceColor !== null ? 2 : 0) | (material.fog && scene && scene.fog ? 4 : 0) |
        (material.vertexColors ? 8 : 0) | (material.map ? 16 : 0) | (material.alphaTest > 0 ? 32 : 0) | (material.sizeAttenuation ? 64 : 0) |
        (object.isSprite ? 128 : object.isPoints ? 256 : object.isLine ? 512 : 0);
      if (mp.version !== material.version) { mp.version = material.version; mp.programs = []; }
      let program = mp.programs[flags];
      if (program) return program;

      let vs, fs;
      if (material.isShaderMaterial) { vs = material.vertexShader; fs = material.fragmentShader; }
      else if (material.isSpriteMaterial) { vs = SPRITE_VS; fs = SPRITE_FS; }
      else if (material.isPointsMaterial) { vs = POINTS_VS; fs = POINTS_FS; }
      else { vs = MESH_VS; fs = MESH_FS; }

      let defines = '';
      for (const name in material.defines) if (material.defines[name] !== false) defines += '#define ' + name + ' ' + material.defines[name] + '\n';
      if (flags & 1) defines += '#define USE_INSTANCING\n';
      if (flags & 2) defines += '#define USE_INSTANCING_COLOR\n';
      if (flags & 4) defines += '#define USE_FOG\n';
      if (flags & 8) defines += '#define USE_COLOR\n';
      if (!material.isShaderMaterial) {
        if (flags & 16) defines += '#define USE_MAP\n';
        if (flags & 32) defines += '#define ALPHATEST ' + material.alphaTest.toFixed(4) + '\n';
        if (flags & 64) defines += '#define USE_SIZEATTENUATION\n';
      }
      const key = defines + '\u0000' + vs + '\u0000' + fs;
      program = this.programs.get(key);
      if (!program) {
        program = this.link('#version 300 es\n' + VERTEX_HEAD + defines + VERTEX_DECL + resolveIncludes(vs),
          '#version 300 es\n' + FRAGMENT_HEAD + defines + FRAGMENT_DECL + resolveIncludes(fs));
        this.programs.set(key, program);
        this.info.programs.push(program);
      }
      mp.programs[flags] = program;
      mp.currentProgram = program;
      return program;
    }

    link(vertexSource, fragmentSource) {
      const gl = this.gl, handle = gl.createProgram();
      const shaders = [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]].map(([type, source]) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(handle, s);
        return s;
      });
      gl.linkProgram(handle);
      const program = { id: this.info.programs.length + 1, program: handle, uniforms: [], attributes: [], byName: {}, renderId: -1, broken: false };
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
        console.error('Shader error: ' + gl.getProgramInfoLog(handle) + shaders.map(s => gl.getShaderInfoLog(s)).join('\n'));
        program.broken = true;
        return program;
      }
      for (const s of shaders) gl.deleteShader(s);
      gl.useProgram(handle);
      this.cache.program = program;
      let unit = 0;
      for (let i = 0, n = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const info = gl.getActiveUniform(handle, i), name = info.name.replace(/\[0\]$/, '');
        const u = { name, type: info.type, size: info.size, location: gl.getUniformLocation(handle, info.name), a: NaN, b: NaN, c: NaN, d: NaN, unit: -1, buffer: null, last: null };
        if (info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_2D_SHADOW) {
          u.unit = unit;
          gl.uniform1iv(u.location, Int32Array.from({ length: info.size }, (v, k) => unit + k));
          unit += info.size;
        }
        program.byName[name] = u;
        if (!BUILTIN.has(name)) program.uniforms.push(u);
      }
      for (let i = 0, n = gl.getProgramParameter(handle, gl.ACTIVE_ATTRIBUTES); i < n; i++) {
        const info = gl.getActiveAttrib(handle, i);
        if (info.name.startsWith('gl_')) continue;
        program.attributes.push({ name: info.name, location: gl.getAttribLocation(handle, info.name), slots: info.type === gl.FLOAT_MAT4 ? 4 : 1 });
      }
      return program;
    }

    useProgram(program) {
      if (this.cache.program !== program) { this.cache.program = program; this.gl.useProgram(program.program); }
    }

    // ---------- uniforms ----------
    setUniform(u, value) {
      const gl = this.gl;
      if (value === undefined) return;
      if (u.unit >= 0) {
        if (u.size > 1) for (let k = 0; k < u.size; k++) this.bindTexture(value && value[k], u.unit + k);
        else this.bindTexture(value, u.unit);
        return;
      }
      if (value === null) return;
      const type = u.type;
      if (u.size > 1) {
        const width = type === gl.FLOAT_VEC2 ? 2 : type === gl.FLOAT_VEC3 ? 3 : type === gl.FLOAT_VEC4 ? 4 : type === gl.FLOAT_MAT3 ? 9 : type === gl.FLOAT_MAT4 ? 16 : 1;
        let data = value;
        if (typeof value[0] !== 'number') {
          data = u.buffer || (u.buffer = new Float32Array(u.size * width));
          for (let i = 0; i < u.size && i < value.length; i++) {
            const v = value[i];
            if (v.elements) data.set(v.elements, i * width);
            else if (v.isColor) { data[i * 3] = v.r; data[i * 3 + 1] = v.g; data[i * 3 + 2] = v.b; }
            else { data[i * width] = v.x; data[i * width + 1] = v.y; if (width > 2) data[i * width + 2] = v.z; if (width > 3) data[i * width + 3] = v.w; }
          }
        }
        if (unchanged(u, data)) return;
        if (type === gl.FLOAT) gl.uniform1fv(u.location, data);
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(u.location, data);
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(u.location, data);
        else if (type === gl.FLOAT_VEC4) gl.uniform4fv(u.location, data);
        else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.location, false, data);
        else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.location, false, data);
        else gl.uniform1iv(u.location, data);
        return;
      }
      switch (type) {
        case gl.FLOAT: if (u.a !== +value) { u.a = +value; gl.uniform1f(u.location, u.a); } break;
        case gl.INT: case gl.BOOL: if (u.a !== (value | 0)) { u.a = value | 0; gl.uniform1i(u.location, u.a); } break;
        case gl.FLOAT_VEC2: if (u.a !== value.x || u.b !== value.y) { u.a = value.x; u.b = value.y; gl.uniform2f(u.location, u.a, u.b); } break;
        case gl.FLOAT_VEC3: {
          const colour = value.isColor, x = colour ? value.r : value.x, y = colour ? value.g : value.y, z = colour ? value.b : value.z;
          if (u.a !== x || u.b !== y || u.c !== z) { u.a = x; u.b = y; u.c = z; gl.uniform3f(u.location, x, y, z); }
          break;
        }
        case gl.FLOAT_VEC4: {
          const x = value.x, y = value.y, z = value.z, w = value.w;
          if (u.a !== x || u.b !== y || u.c !== z || u.d !== w) { u.a = x; u.b = y; u.c = z; u.d = w; gl.uniform4f(u.location, x, y, z, w); }
          break;
        }
        case gl.FLOAT_MAT3: this.matrix3(u, value.elements || value); break;
        case gl.FLOAT_MAT4: this.matrix4(u, value.elements || value); break;
        default: break;
      }
    }
    matrix3(u, elements) { if (!unchanged(u, elements)) this.gl.uniformMatrix3fv(u.location, false, elements); }
    matrix4(u, elements) { if (!unchanged(u, elements)) this.gl.uniformMatrix4fv(u.location, false, elements); }

    // ---------- textures ----------
    activeUnit(unit) { if (this.cache.unit !== unit) { this.cache.unit = unit; this.gl.activeTexture(this.gl.TEXTURE0 + unit); } }
    glFilter(f) {
      const gl = this.gl;
      return [gl.NEAREST, gl.NEAREST_MIPMAP_NEAREST, gl.NEAREST_MIPMAP_LINEAR, gl.LINEAR, gl.LINEAR_MIPMAP_NEAREST, gl.LINEAR_MIPMAP_LINEAR][f - THREE.NearestFilter];
    }
    glWrap(w) { const gl = this.gl; return w === THREE.RepeatWrapping ? gl.REPEAT : w === THREE.MirroredRepeatWrapping ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE; }
    sampling(texture, mipmaps) {
      const gl = this.gl;
      let min = texture.minFilter;
      if (!mipmaps) min = min <= THREE.NearestMipmapLinearFilter ? THREE.NearestFilter : THREE.LinearFilter;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, this.glFilter(min));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, this.glFilter(texture.magFilter));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, this.glWrap(texture.wrapS));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, this.glWrap(texture.wrapT));
    }
    watch(texture, p) {
      if (texture.onDispose) return;
      texture.onDispose = () => {
        if (p.glTexture && !texture.isTargetTexture) { this.gl.deleteTexture(p.glTexture); this.info.memory.textures--; }
        this.store.delete(texture);
        this.cache.unit = undefined;
        this.bound.length = 0;
      };
    }
    bindTexture(texture, unit) {
      let handle = this.emptyTexture;
      if (texture) {
        const p = this.props(texture);
        if (!texture.isTargetTexture && !texture.isDepthTexture && texture.version > 0 && p.version !== texture.version) {
          this.activeUnit(unit);
          this.upload(texture, p);
          this.bound[unit] = undefined;
        }
        if (p.glTexture) handle = p.glTexture;
      }
      if (this.bound[unit] === handle) return;
      this.bound[unit] = handle;
      this.activeUnit(unit);
      this.gl.bindTexture(this.gl.TEXTURE_2D, handle);
    }
    upload(texture, p) {
      const gl = this.gl, image = texture.image;
      if (!image || (!texture.isDataTexture && (image.complete === false || !image.width || !image.height))) return;
      if (!p.glTexture) { p.glTexture = gl.createTexture(); this.info.memory.textures++; this.watch(texture, p); }
      gl.bindTexture(gl.TEXTURE_2D, p.glTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, texture.flipY);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, texture.premultiplyAlpha);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, texture.unpackAlignment);
      const mipmaps = texture.generateMipmaps && texture.minFilter !== THREE.NearestFilter && texture.minFilter !== THREE.LinearFilter;
      this.sampling(texture, mipmaps);
      let format = gl.RGBA, internal = gl.RGBA8, type = gl.UNSIGNED_BYTE;
      if (texture.format === THREE.LuminanceFormat) { format = internal = gl.LUMINANCE; }
      else if (texture.format === THREE.RedFormat) { format = gl.RED; internal = texture.type === THREE.FloatType ? gl.R32F : gl.R8; }
      else if (texture.format === THREE.RGBFormat) { format = gl.RGB; internal = gl.RGB8; }
      else if (texture.type === THREE.FloatType) internal = gl.RGBA32F;
      else if (texture.type === THREE.HalfFloatType) internal = gl.RGBA16F;
      if (texture.type === THREE.FloatType) type = gl.FLOAT;
      else if (texture.type === THREE.HalfFloatType) type = gl.HALF_FLOAT;
      if (texture.isDataTexture) gl.texImage2D(gl.TEXTURE_2D, 0, internal, image.width, image.height, 0, format, type, image.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, type, image);
      if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
      p.version = texture.version;
    }

    setupTarget(target) {
      const p = this.props(target), gl = this.gl;
      if (p.__webglFramebuffer) return p.__webglFramebuffer;
      const w = target.width, h = target.height;
      const framebuffer = p.__webglFramebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      this.activeUnit(0);
      this.bound.length = 0;

      const texture = target.texture, tp = this.props(texture);
      tp.glTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tp.glTexture);
      this.sampling(texture, false);
      const half = texture.type === THREE.HalfFloatType, float = texture.type === THREE.FloatType;
      gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : float ? gl.RGBA32F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : float ? gl.FLOAT : gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tp.glTexture, 0);
      this.info.memory.textures++;

      let depth = null, renderbuffer = null;
      if (target.depthTexture) {
        const dt = target.depthTexture, dp = this.props(dt);
        depth = dp.glTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, depth);
        this.sampling(dt, false);
        const internal = dt.type === THREE.FloatType ? gl.DEPTH_COMPONENT32F : dt.type === THREE.UnsignedIntType ? gl.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT16;
        const type = dt.type === THREE.FloatType ? gl.FLOAT : dt.type === THREE.UnsignedIntType ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.DEPTH_COMPONENT, type, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
        dt.isTargetTexture = true;
      } else if (target.depthBuffer) {
        renderbuffer = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, renderbuffer);
      }
      const depthTexture = target.depthTexture;
      target.onDispose = () => {
        gl.deleteFramebuffer(framebuffer);
        gl.deleteTexture(tp.glTexture);
        if (depth) gl.deleteTexture(depth);
        if (renderbuffer) gl.deleteRenderbuffer(renderbuffer);
        this.info.memory.textures--;
        this.store.delete(target); this.store.delete(texture);
        if (depthTexture) this.store.delete(depthTexture);
        this.cache.unit = undefined;
        this.bound.length = 0;
        if (this.target === target) this.setRenderTarget(null);
      };
      return framebuffer;
    }

    // ---------- vertex buffers ----------
    updateBuffer(attribute, target) {
      const gl = this.gl;
      let entry = this.attributeBuffers.get(attribute);
      if (!entry) {
        entry = { buffer: gl.createBuffer(), version: attribute.version, bytes: attribute.array.byteLength };
        gl.bindVertexArray(null); this.cache.vao = null;
        gl.bindBuffer(target, entry.buffer);
        gl.bufferData(target, attribute.array, attribute.usage);
        this.attributeBuffers.set(attribute, entry);
      } else if (entry.version !== attribute.version) {
        gl.bindVertexArray(null); this.cache.vao = null;
        gl.bindBuffer(target, entry.buffer);
        const array = attribute.array, range = attribute.updateRange;
        if (array.byteLength !== entry.bytes) { gl.bufferData(target, array, attribute.usage); entry.bytes = array.byteLength; }
        else if (range.count !== -1) { if (range.count > 0) gl.bufferSubData(target, range.offset * array.BYTES_PER_ELEMENT, array, range.offset, range.count); range.count = -1; }
        else gl.bufferSubData(target, 0, array);
        entry.version = attribute.version;
      }
      return entry.buffer;
    }
    freeBuffer(attribute) {
      const entry = attribute && this.attributeBuffers.get(attribute);
      if (!entry) return;
      this.gl.deleteBuffer(entry.buffer);
      this.attributeBuffers.delete(attribute);
      this.bufferEpoch++;
    }
    geometryProps(geometry) {
      const p = this.props(geometry);
      if (!p.vaos) {
        p.vaos = new Map();
        this.info.memory.geometries++;
        geometry.onDispose = () => {
          this.gl.bindVertexArray(null); this.cache.vao = null;
          for (const v of p.vaos.values()) this.gl.deleteVertexArray(v.vao);
          if (p.wire) { p.wire.attributes = {}; p.wire.dispose(); }
          for (const name in geometry.attributes) this.freeBuffer(geometry.attributes[name]);
          this.freeBuffer(geometry.index);
          this.store.delete(geometry);
          this.info.memory.geometries--;
        };
      }
      return p;
    }

    bindGeometry(geometry, program, object) {
      const gl = this.gl, p = this.geometryProps(geometry), instanced = object.isInstancedMesh === true;
      const key = instanced ? program.id + ':' + object.id : program.id;
      let v = p.vaos.get(key);
      let stale = v === undefined || v.layout !== geometry.layoutVersion;
      if (!stale) {
        const sources = v.sources, checkEpoch = v.epoch !== this.bufferEpoch;
        for (let i = 0; i < sources.length; i++) {
          const s = sources[i];
          // an instanced mesh may have swapped in a new instance attribute
          if (instanced && (s.name === 'instanceMatrix' || s.name === 'instanceColor') && object[s.name] !== s.data) { stale = true; break; }
          if (checkEpoch && this.attributeBuffers.get(s.data) !== s.entry) { stale = true; break; }
          if (s.entry.version !== s.data.version) this.updateBuffer(s.data, s.name === 'index' ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER);
        }
        v.epoch = this.bufferEpoch;
      }
      let lookup = null;
      if (stale) {
        lookup = name => instanced && (name === 'instanceMatrix' || name === 'instanceColor') ? object[name] : geometry.attributes[name];
        for (const a of program.attributes) {
          const data = lookup(a.name);
          if (data) this.updateBuffer(data, gl.ARRAY_BUFFER);
        }
        if (geometry.index) this.updateBuffer(geometry.index, gl.ELEMENT_ARRAY_BUFFER);
      }

      if (stale) {
        if (v) gl.deleteVertexArray(v.vao);
        v = { vao: gl.createVertexArray(), layout: geometry.layoutVersion, epoch: this.bufferEpoch, sources: [], missing: [], instanceLimit: Infinity };
        gl.bindVertexArray(v.vao);
        this.cache.vao = v.vao;
        for (const a of program.attributes) {
          const data = lookup(a.name);
          if (!data) { v.missing.push(a); continue; }
          const buffer = this.attributeBuffers.get(data).buffer, array = data.array;
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          const type = array instanceof Float32Array ? gl.FLOAT : array instanceof Uint8Array ? gl.UNSIGNED_BYTE : array instanceof Uint16Array ? gl.UNSIGNED_SHORT :
            array instanceof Uint32Array ? gl.UNSIGNED_INT : array instanceof Int8Array ? gl.BYTE : array instanceof Int16Array ? gl.SHORT : gl.INT;
          const divisor = data.isInstancedBufferAttribute ? data.meshPerAttribute : (instanced && (a.name === 'instanceMatrix' || a.name === 'instanceColor') ? 1 : 0);
          const size = a.slots === 4 ? 4 : data.itemSize, stride = a.slots === 4 ? 64 : 0;
          for (let s = 0; s < a.slots; s++) {
            gl.enableVertexAttribArray(a.location + s);
            gl.vertexAttribPointer(a.location + s, size, type, data.normalized, stride, s * 16);
            gl.vertexAttribDivisor(a.location + s, divisor);
          }
          if (data.isInstancedBufferAttribute) v.instanceLimit = Math.min(v.instanceLimit, data.count * data.meshPerAttribute);
          v.sources.push({ data, entry: this.attributeBuffers.get(data), name: a.name });
        }
        if (geometry.index) {
          const buffer = this.attributeBuffers.get(geometry.index).buffer;
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
          v.sources.push({ data: geometry.index, entry: this.attributeBuffers.get(geometry.index), name: 'index' });
        }
        p.vaos.set(key, v);
      } else if (this.cache.vao !== v.vao) {
        gl.bindVertexArray(v.vao);
        this.cache.vao = v.vao;
      }
      for (const a of v.missing) {
        if (a.name === 'color' || a.name === 'instanceColor') gl.vertexAttrib4f(a.location, 1, 1, 1, 1);
        else gl.vertexAttrib4f(a.location, 0, 0, 0, 1);
      }
      return v;
    }

    // a twin of the geometry whose index lists triangle edges as lines
    wireframeOf(geometry) {
      const p = this.geometryProps(geometry);
      if (p.wire && p.wire.userData.layout === geometry.layoutVersion) return p.wire;
      if (p.wire) p.wire.dispose();
      const index = geometry.index, count = index ? index.count : geometry.attributes.position.count, lines = new Uint32Array(count * 2);
      for (let i = 0; i < count; i += 3) {
        const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
        lines.set([a, b, b, c, c, a], i * 2);
      }
      const wire = new THREE.BufferGeometry();
      wire.attributes = geometry.attributes;
      wire.setIndex(new THREE.BufferAttribute(lines, 1));
      wire.userData.layout = geometry.layoutVersion;
      return (p.wire = wire);
    }

    // ---------- occlusion ----------
    // A region is a world-space box whose `hidden` flag follows what the GPU reports.
    region(x, y, z, hx, hy, hz) {
      return { x, y, z, hx, hy, hz, query: null, pending: false, stale: false, hidden: false, dead: false, age: (this.regionCount = (this.regionCount | 0) + 1) % RETEST };
    }
    // mark as visible, ignoring any answer still on its way
    reveal(s) {
      if (s.pending) s.stale = true;
      if (s.hidden) { s.hidden = false; this.occlusionStats.changes++; }
    }
    release(s) {
      if (s.query !== null) this.gl.deleteQuery(s.query);
      s.query = null; s.pending = false; s.dead = true;
    }
    // take in the latest answer, queue the next test, and return whether the box is currently hidden
    judge(s, camera) {
      const gl = this.gl;
      if (s.pending && gl.getQueryParameter(s.query, gl.QUERY_RESULT_AVAILABLE)) {
        const hidden = !gl.getQueryParameter(s.query, gl.QUERY_RESULT);
        s.pending = false;
        if (s.stale) s.stale = false;
        else if (hidden !== s.hidden) { s.hidden = hidden; this.occlusionStats.changes++; }
      }
      // a box around the camera, or outside the view, cannot be judged: treat it as visible
      const e = camera.matrixWorld.elements, near = camera.near + 0.5;
      const inside = Math.abs(e[12] - s.x) < s.hx + near && Math.abs(e[13] - s.y) < s.hy + near && Math.abs(e[14] - s.z) < s.hz + near;
      this.sphere.center.set(s.x, s.y, s.z);
      this.sphere.radius = Math.hypot(s.hx, s.hy, s.hz);
      if (inside || !this.frustum.intersectsSphere(this.sphere)) { this.reveal(s); return false; }
      // only a view that draws the world (layers 0 and 1) has the depth to test against
      if ((camera.layers.mask & 3) === 3) this.queries.push(s);
      return s.hidden;
    }
    occluded(object, camera) {
      const box = object.occlusionBox, m = object.matrixWorld.elements;
      const s = object.occlusionState || (object.occlusionState = this.region(0, 0, 0, 0, 0, 0));
      const scale = Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), 1);
      s.x = m[12] + box.x; s.y = m[13] + box.y * scale; s.z = m[14] + box.z;
      s.hx = box.hx * scale; s.hy = box.hy * scale; s.hz = box.hz * scale;
      return this.judge(s, camera);
    }

    boxResources() {
      if (this.boxes) return this.boxes;
      const gl = this.gl, program = this.link('#version 300 es\n' + VERTEX_HEAD + BOX_VS, '#version 300 es\n' + FRAGMENT_HEAD + BOX_FS);
      this.info.programs.push(program);
      const corners = new THREE.BoxGeometry(2, 2, 2);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      this.cache.vao = vao;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, corners.attributes.position.array, gl.STATIC_DRAW);
      const location = gl.getAttribLocation(program.program, 'position');
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners.index.array), gl.STATIC_DRAW);
      return (this.boxes = { program, vao });
    }

    runQueries() {
      const gl = this.gl, { program, vao } = this.boxResources(), named = program.byName;
      this.useProgram(program);
      this.setMaterialState(BOX_STATE, false);
      if (this.cache.vao !== vao) { gl.bindVertexArray(vao); this.cache.vao = vao; }
      gl.uniformMatrix4fv(named.viewProjection.location, false, this.projScreen.elements);
      for (const s of this.queries) {
        if (s.pending || (!s.hidden && ++s.age < RETEST)) continue;
        s.age = 0;
        if (s.query === null) s.query = gl.createQuery();
        gl.uniform3f(named.boxCenter.location, s.x, s.y, s.z);
        gl.uniform3f(named.boxHalf.location, s.hx, s.hy, s.hz);
        gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, s.query);
        gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
        gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
        s.pending = true;
        this.occlusionStats.tested++;
      }
    }

    // ---------- drawing ----------
    push(object, geometry, material, group, z) {
      let item = this.pool[this.used];
      if (!item) this.pool[this.used] = item = {};
      this.used++;
      item.object = object; item.geometry = geometry; item.material = material; item.group = group; item.z = z;
      (material.transparent ? this.transparent : this.opaque).push(item);
    }

    inFrustum(object) {
      const s = this.sphere;
      if (object.isSprite) {
        s.center.set(0, 0, 0); s.radius = 0.7071067811865476;
      } else {
        const g = object.geometry;
        if (g.boundingSphere === null) g.computeBoundingSphere();
        if (g.boundingSphere === null) return true;
        s.center.copy(g.boundingSphere.center); s.radius = g.boundingSphere.radius;
      }
      return this.frustum.intersectsSphere(s.applyMatrix4(object.matrixWorld));
    }

    collect(object, camera) {
      if (object.visible === false) return;
      if (object.occlusionBox !== undefined && camera === this.occlusionCamera && this.judging && this.occluded(object, camera)) return;
      if (object.geometry && object.material && object.layers.test(camera.layers) && (!object.frustumCulled || this.inFrustum(object))) {
        const z = this.sortObjects ? this.point.setFromMatrixPosition(object.matrixWorld).applyMatrix4(this.projScreen).z : 0;
        const material = object.material, geometry = object.geometry;
        if (Array.isArray(material)) {
          for (const group of geometry.groups) {
            const m = material[group.materialIndex];
            if (m && m.visible) this.push(object, geometry, m, group, z);
          }
        } else if (material.visible) this.push(object, geometry, material, null, z);
      }
      const children = object.children;
      for (let i = 0, n = children.length; i < n; i++) this.collect(children[i], camera);
    }

    render(scene, camera) {
      if (scene.autoUpdate !== false) scene.updateMatrixWorld();
      if (camera.parent === null) camera.updateMatrixWorld();
      if (scene.isScene) scene.onBeforeRender(this, scene, camera, this.target);
      if (this.info.autoReset) this.info.reset();
      this.renderId++;
      this.opaque.length = 0; this.transparent.length = 0; this.used = 0;
      this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.projScreen);
      this.queries.length = 0;
      this.judging = !scene.overrideMaterial;
      this.collect(scene, camera);
      if (this.judging && camera === this.occlusionCamera && scene === this.occlusionScene) {
        for (const s of this.occlusionRegions) if (!s.dead) this.judge(s, camera);
      }
      if (this.sortObjects) {
        this.opaque.sort((a, b) => a.object.renderOrder - b.object.renderOrder || a.material.id - b.material.id || a.z - b.z || a.object.id - b.object.id);
        this.transparent.sort((a, b) => a.object.renderOrder - b.object.renderOrder || b.z - a.z || a.object.id - b.object.id);
      }
      const background = scene.background;
      const forced = !!(background && background.isColor);
      if (this.autoClear || forced) {
        this.clearWith(forced ? background : this.clearColor, forced ? 1 : this.clearAlpha, this.autoClearColor, this.autoClearDepth, this.autoClearStencil);
      }
      for (const item of this.opaque) this.draw(item, scene, camera);
      if (this.queries.length) this.runQueries();
      for (const item of this.transparent) this.draw(item, scene, camera);
      // leave the masks open so a following clear() works
      this.setDepthWrite(true);
      this.setColorWrite(true);
      this.toggle('offset', this.gl.POLYGON_OFFSET_FILL, false);
      this.gl.bindVertexArray(null);
      this.cache.vao = null;
    }

    draw(item, scene, camera) {
      const gl = this.gl, object = item.object, geometry = item.geometry, group = item.group;
      const material = scene.overrideMaterial || item.material;
      object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
      object.onBeforeRender(this, scene, camera, geometry, material, group);
      const program = this.getProgram(material, object, scene);
      if (program.broken) return;
      this.useProgram(program);
      this.setMaterialState(material, object.isMesh === true && mirrored(object.matrixWorld.elements));

      const named = program.byName;
      if (program.renderId !== this.renderId) {
        program.renderId = this.renderId;
        if (named.projectionMatrix) this.matrix4(named.projectionMatrix, camera.projectionMatrix.elements);
        if (named.viewMatrix) this.matrix4(named.viewMatrix, camera.matrixWorldInverse.elements);
        if (named.cameraPosition) { const e = camera.matrixWorld.elements; gl.uniform3f(named.cameraPosition.location, e[12], e[13], e[14]); }
        if (named.isOrthographic) gl.uniform1i(named.isOrthographic.location, camera.isOrthographicCamera ? 1 : 0);
      }
      if (named.modelMatrix) this.matrix4(named.modelMatrix, object.matrixWorld.elements);
      if (named.modelViewMatrix) this.matrix4(named.modelViewMatrix, object.modelViewMatrix.elements);
      if (named.normalMatrix) this.matrix3(named.normalMatrix, object.normalMatrix.getNormalMatrix(object.modelViewMatrix).elements);

      if (material.isShaderMaterial) {
        const values = material.uniforms;
        for (const u of program.uniforms) { const v = values[u.name]; if (v !== undefined) this.setUniform(u, v.value); }
      } else {
        if (named.diffuse && material.color) this.setUniform(named.diffuse, material.color);
        if (named.diffuse && !material.color) this.setUniform(named.diffuse, this.clearColor);
        if (named.opacity) this.setUniform(named.opacity, material.opacity);
        if (named.map) this.setUniform(named.map, material.map);
        if (named.uvTransform && material.map) {
          const t = material.map, c = Math.cos(t.rotation), s = Math.sin(t.rotation), sx = t.repeat.x, sy = t.repeat.y, cx = t.center.x, cy = t.center.y;
          const m = this.uvMatrix || (this.uvMatrix = new Float32Array(9));
          m[0] = sx * c; m[1] = -sy * s; m[2] = 0; m[3] = sx * s; m[4] = sy * c; m[5] = 0;
          m[6] = -sx * (c * cx + s * cy) + cx + t.offset.x; m[7] = -sy * (-s * cx + c * cy) + cy + t.offset.y; m[8] = 1;
          this.matrix3(named.uvTransform, m);
        }
        if (named.rotation) this.setUniform(named.rotation, material.rotation);
        if (named.center) this.setUniform(named.center, object.center);
        if (named.size) this.setUniform(named.size, material.size * this.pixelRatio);
        if (named.scale) this.setUniform(named.scale, this.height * this.pixelRatio * 0.5);
      }
      const fog = scene.fog;
      if (fog && material.fog) {
        if (named.fogColor) this.setUniform(named.fogColor, fog.color);
        if (named.fogNear) this.setUniform(named.fogNear, fog.near);
        if (named.fogFar) this.setUniform(named.fogFar, fog.far);
      }

      const wire = material.wireframe === true && object.isMesh === true;
      const source = wire ? this.wireframeOf(geometry) : geometry;
      const vao = this.bindGeometry(source, program, object);
      const index = geometry.index, position = geometry.attributes.position;
      let start = geometry.drawRange.start, end = geometry.drawRange.start + geometry.drawRange.count;
      if (group) { start = Math.max(start, group.start); end = Math.min(end, group.start + group.count); }
      end = Math.min(end, index ? index.count : position ? position.count : 0);
      let count = end - start;
      if (count <= 0) return;
      if (wire) { start *= 2; count *= 2; }

      const mode = wire || object.isLineSegments ? gl.LINES : object.isLine ? gl.LINE_STRIP : object.isPoints ? gl.POINTS : gl.TRIANGLES;
      let instances = -1;
      if (object.isInstancedMesh) instances = object.count;
      else if (geometry.isInstancedBufferGeometry) instances = Math.min(geometry.instanceCount, vao.instanceLimit);
      if (instances === 0 || instances === Infinity) return;
      const elements = source.index;
      if (elements) {
        const type = elements.array instanceof Uint32Array ? gl.UNSIGNED_INT : elements.array instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.UNSIGNED_SHORT;
        const offset = start * elements.array.BYTES_PER_ELEMENT;
        if (instances < 0) gl.drawElements(mode, count, type, offset);
        else gl.drawElementsInstanced(mode, count, type, offset, instances);
      } else if (instances < 0) gl.drawArrays(mode, start, count);
      else gl.drawArraysInstanced(mode, start, count, instances);

      const stats = this.info.render, n = instances < 0 ? 1 : instances;
      stats.calls++;
      if (mode === gl.TRIANGLES) stats.triangles += count / 3 * n;
      else if (mode === gl.POINTS) stats.points += count * n;
      else stats.lines += (mode === gl.LINES ? count / 2 : count - 1) * n;
    }

    // prepare programs ahead of first use
    compile(scene, camera) {
      scene.traverse(object => {
        for (const material of [].concat(object.material || [])) this.getProgram(material, object, scene);
      });
    }

    dispose() {
      for (const p of this.programs.values()) this.gl.deleteProgram(p.program);
      this.programs.clear();
    }
    forceContextLoss() { const e = this.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
  }

  THREE.WebGLRenderer = WebGLRenderer;
})();
