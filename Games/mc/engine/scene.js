'use strict';
// ================= ENGINE: scene objects, geometry, materials, textures =================
(() => {
  const { Vector2, Vector3, Vector4, Quaternion, Euler, Matrix3, Matrix4, Color, Box3, Sphere } = THREE;
  let nextId = 1;

  // ---------- events (so the renderer can free GPU objects on dispose) ----------
  class Disposable {
    constructor() { this.id = nextId++; this.onDispose = null; }
    dispose() { if (this.onDispose) { const fn = this.onDispose; this.onDispose = null; fn(this); } }
  }

  // ---------- objects ----------
  class Layers {
    constructor() { this.mask = 1; }
    set(n) { this.mask = (1 << n) >>> 0; }
    enable(n) { this.mask = (this.mask | (1 << n)) >>> 0; }
    enableAll() { this.mask = 0xffffffff >>> 0; }
    disable(n) { this.mask = (this.mask & ~(1 << n)) >>> 0; }
    toggle(n) { this.mask = (this.mask ^ (1 << n)) >>> 0; }
    test(other) { return (this.mask & other.mask) !== 0; }
  }

  class Object3D {
    constructor() {
      this.id = nextId++;
      this.name = '';
      this.parent = null;
      this.children = [];
      this.up = new Vector3(0, 1, 0);
      this.position = new Vector3();
      this.rotation = new Euler();
      this.quaternion = new Quaternion();
      this.scale = new Vector3(1, 1, 1);
      this.rotation.changed = () => this.quaternion.setFromEuler(this.rotation, false);
      this.quaternion.changed = () => this.rotation.setFromQuaternion(this.quaternion, undefined, false);
      this.matrix = new Matrix4();
      this.matrixWorld = new Matrix4();
      this.matrixAutoUpdate = true;
      this.matrixWorldNeedsUpdate = false;
      this.modelViewMatrix = new Matrix4();
      this.normalMatrix = new Matrix3();
      this.layers = new Layers();
      this.visible = true;
      this.castShadow = false;
      this.receiveShadow = false;
      this.frustumCulled = true;
      this.renderOrder = 0;
      this.userData = {};
    }
    onBeforeRender() {}
    onAfterRender() {}
    add(...objects) {
      for (const o of objects) {
        if (!o || o === this) continue;
        if (o.parent) o.parent.remove(o);
        o.parent = this;
        this.children.push(o);
      }
      return this;
    }
    remove(...objects) {
      for (const o of objects) {
        const i = this.children.indexOf(o);
        if (i !== -1) { o.parent = null; this.children.splice(i, 1); }
      }
      return this;
    }
    removeFromParent() { if (this.parent) this.parent.remove(this); return this; }
    clear() { for (const o of this.children) o.parent = null; this.children.length = 0; return this; }
    attach(o) {
      this.updateWorldMatrix(true, false);
      const m = this.matrixWorld.clone().invert();
      if (o.parent) { o.parent.updateWorldMatrix(true, false); m.multiply(o.parent.matrixWorld); }
      o.applyMatrix4(m);
      this.add(o);
      o.updateWorldMatrix(false, true);
      return this;
    }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
    getObjectByName(name) {
      if (this.name === name) return this;
      for (const c of this.children) { const found = c.getObjectByName(name); if (found) return found; }
      return undefined;
    }
    updateMatrix() {
      this.matrix.compose(this.position, this.quaternion, this.scale);
      this.matrixWorldNeedsUpdate = true;
    }
    updateMatrixWorld(force) {
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.matrixWorldNeedsUpdate || force) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix);
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
        this.matrixWorldNeedsUpdate = false;
        force = true;
      }
      const c = this.children;
      for (let i = 0, n = c.length; i < n; i++) c[i].updateMatrixWorld(force);
    }
    updateWorldMatrix(parents, children) {
      if (parents && this.parent) this.parent.updateWorldMatrix(true, false);
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.parent === null) this.matrixWorld.copy(this.matrix);
      else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      if (children) for (const c of this.children) c.updateWorldMatrix(false, true);
    }
    applyMatrix4(m) {
      if (this.matrixAutoUpdate) this.updateMatrix();
      this.matrix.premultiply(m);
      this.matrix.decompose(this.position, this.quaternion, this.scale);
    }
    lookAt(x, y, z) {
      const target = x.isVector3 ? x.clone() : new Vector3(x, y, z);
      this.updateWorldMatrix(true, false);
      const position = new Vector3().setFromMatrixPosition(this.matrixWorld);
      const m = new Matrix4();
      if (this.isCamera) m.lookAt(position, target, this.up); else m.lookAt(target, position, this.up);
      this.quaternion.setFromRotationMatrix(m);
      if (this.parent) {
        m.extractRotation(this.parent.matrixWorld);
        this.quaternion.premultiply(new Quaternion().setFromRotationMatrix(m).invert());
      }
    }
    getWorldPosition(out) { this.updateWorldMatrix(true, false); return out.setFromMatrixPosition(this.matrixWorld); }
    getWorldQuaternion(out) {
      this.updateWorldMatrix(true, false);
      this.matrixWorld.decompose(new Vector3(), out, new Vector3());
      return out;
    }
    getWorldDirection(out) { this.updateWorldMatrix(true, false); const e = this.matrixWorld.elements; return out.set(e[8], e[9], e[10]).normalize(); }
    localToWorld(v) { return v.applyMatrix4(this.matrixWorld); }
    worldToLocal(v) { return v.applyMatrix4(this.matrixWorld.clone().invert()); }
    translateOnAxis(axis, d) { return this.position.addScaledVector(axis.clone().applyQuaternion(this.quaternion), d), this; }
    translateX(d) { return this.translateOnAxis(new Vector3(1, 0, 0), d); }
    translateY(d) { return this.translateOnAxis(new Vector3(0, 1, 0), d); }
    translateZ(d) { return this.translateOnAxis(new Vector3(0, 0, 1), d); }
    rotateOnAxis(axis, a) { this.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, a)); return this; }
    rotateX(a) { return this.rotateOnAxis(new Vector3(1, 0, 0), a); }
    rotateY(a) { return this.rotateOnAxis(new Vector3(0, 1, 0), a); }
    rotateZ(a) { return this.rotateOnAxis(new Vector3(0, 0, 1), a); }
    copy(source, recursive = true) {
      this.name = source.name;
      this.up.copy(source.up);
      this.position.copy(source.position);
      this.rotation.order = source.rotation.order;
      this.quaternion.copy(source.quaternion);
      this.scale.copy(source.scale);
      this.matrix.copy(source.matrix);
      this.matrixWorld.copy(source.matrixWorld);
      this.matrixAutoUpdate = source.matrixAutoUpdate;
      this.matrixWorldNeedsUpdate = source.matrixWorldNeedsUpdate;
      this.layers.mask = source.layers.mask;
      this.visible = source.visible;
      this.castShadow = source.castShadow;
      this.receiveShadow = source.receiveShadow;
      this.frustumCulled = source.frustumCulled;
      this.renderOrder = source.renderOrder;
      this.userData = JSON.parse(JSON.stringify(source.userData));
      if (recursive) for (const c of source.children) this.add(c.clone());
      return this;
    }
    clone(recursive) { return new this.constructor().copy(this, recursive); }
  }

  class Group extends Object3D {}

  class Scene extends Object3D {
    constructor() { super(); this.background = null; this.fog = null; this.overrideMaterial = null; this.autoUpdate = true; }
  }

  class Fog {
    constructor(color, near = 1, far = 1000) { this.color = new Color(color); this.near = near; this.far = far; }
  }

  class Mesh extends Object3D {
    constructor(geometry = new BufferGeometry(), material = new MeshBasicMaterial()) { super(); this.geometry = geometry; this.material = material; }
    copy(source, recursive) { super.copy(source, recursive); this.material = source.material; this.geometry = source.geometry; return this; }
  }

  class InstancedMesh extends Mesh {
    constructor(geometry, material, count) {
      super(geometry, material);
      this.count = count;
      this.instanceMatrix = new BufferAttribute(new Float32Array(count * 16), 16);
      this.instanceColor = null;
      this.frustumCulled = true;
    }
    setMatrixAt(i, m) { m.toArray(this.instanceMatrix.array, i * 16); }
    getMatrixAt(i, m) { m.fromArray(this.instanceMatrix.array, i * 16); }
    setColorAt(i, c) {
      if (this.instanceColor === null) this.instanceColor = new BufferAttribute(new Float32Array(this.instanceMatrix.count * 3), 3);
      c.toArray(this.instanceColor.array, i * 3);
    }
    dispose() { if (this.onDispose) this.onDispose(this); }
  }

  class Line extends Object3D {
    constructor(geometry = new BufferGeometry(), material = new LineBasicMaterial()) { super(); this.geometry = geometry; this.material = material; }
  }
  class LineSegments extends Line {}
  class Points extends Object3D {
    constructor(geometry = new BufferGeometry(), material = new PointsMaterial()) { super(); this.geometry = geometry; this.material = material; }
  }

  let spriteGeometry = null;
  class Sprite extends Object3D {
    constructor(material = new SpriteMaterial()) {
      super();
      if (!spriteGeometry) {
        spriteGeometry = new BufferGeometry();
        spriteGeometry.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        spriteGeometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
        spriteGeometry.setIndex([0, 1, 2, 0, 2, 3]);
      }
      this.geometry = spriteGeometry;
      this.material = material;
      this.center = new Vector2(0.5, 0.5);
    }
  }

  // ---------- cameras ----------
  class Camera extends Object3D {
    constructor() { super(); this.matrixWorldInverse = new Matrix4(); this.projectionMatrix = new Matrix4(); this.projectionMatrixInverse = new Matrix4(); }
    copy(source, recursive) {
      super.copy(source, recursive);
      this.matrixWorldInverse.copy(source.matrixWorldInverse);
      this.projectionMatrix.copy(source.projectionMatrix);
      this.projectionMatrixInverse.copy(source.projectionMatrixInverse);
      return this;
    }
    getWorldDirection(out) { this.updateWorldMatrix(true, false); const e = this.matrixWorld.elements; return out.set(-e[8], -e[9], -e[10]).normalize(); }
    updateMatrixWorld(force) { super.updateMatrixWorld(force); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }
    updateWorldMatrix(parents, children) { super.updateWorldMatrix(parents, children); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }
  }
  class PerspectiveCamera extends Camera {
    constructor(fov = 50, aspect = 1, near = 0.1, far = 2000) {
      super();
      this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; this.zoom = 1; this.view = null;
      this.updateProjectionMatrix();
    }
    copy(source, recursive) {
      super.copy(source, recursive);
      this.fov = source.fov; this.aspect = source.aspect; this.near = source.near; this.far = source.far; this.zoom = source.zoom;
      this.view = source.view === null ? null : Object.assign({}, source.view);
      return this;
    }
    setViewOffset(fullWidth, fullHeight, x, y, width, height) {
      this.aspect = fullWidth / fullHeight;
      this.view = { enabled: true, fullWidth, fullHeight, offsetX: x, offsetY: y, width, height };
      this.updateProjectionMatrix();
    }
    clearViewOffset() { if (this.view) this.view.enabled = false; this.updateProjectionMatrix(); }
    updateProjectionMatrix() {
      let top = this.near * Math.tan(Math.PI / 360 * this.fov) / this.zoom, height = 2 * top, width = this.aspect * height, left = -0.5 * width;
      const v = this.view;
      if (v && v.enabled) { left += v.offsetX * width / v.fullWidth; top -= v.offsetY * height / v.fullHeight; width *= v.width / v.fullWidth; height *= v.height / v.fullHeight; }
      this.projectionMatrix.makePerspective(left, left + width, top, top - height, this.near, this.far);
      this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    }
  }
  class OrthographicCamera extends Camera {
    constructor(left = -1, right = 1, top = 1, bottom = -1, near = 0.1, far = 2000) {
      super();
      this.left = left; this.right = right; this.top = top; this.bottom = bottom; this.near = near; this.far = far; this.zoom = 1;
      this.updateProjectionMatrix();
    }
    copy(source, recursive) {
      super.copy(source, recursive);
      for (const k of ['left', 'right', 'top', 'bottom', 'near', 'far', 'zoom']) this[k] = source[k];
      return this;
    }
    updateProjectionMatrix() {
      const dx = (this.right - this.left) / (2 * this.zoom), dy = (this.top - this.bottom) / (2 * this.zoom);
      const cx = (this.right + this.left) / 2, cy = (this.top + this.bottom) / 2;
      this.projectionMatrix.makeOrthographic(cx - dx, cx + dx, cy + dy, cy - dy, this.near, this.far);
      this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    }
  }

  // ---------- attributes and geometry ----------
  class BufferAttribute {
    constructor(array, itemSize, normalized = false) {
      this.array = array;
      this.itemSize = itemSize;
      this.count = array !== undefined ? array.length / itemSize : 0;
      this.normalized = normalized === true;
      this.usage = THREE.StaticDrawUsage;
      this.updateRange = { offset: 0, count: -1 };
      this.version = 0;
    }
    set needsUpdate(v) { if (v === true) this.version++; }
    setUsage(u) { this.usage = u; return this; }
    copy(source) {
      this.array = new source.array.constructor(source.array);
      this.itemSize = source.itemSize; this.count = source.count; this.normalized = source.normalized; this.usage = source.usage;
      return this;
    }
    clone() { return new this.constructor(this.array, this.itemSize).copy(this); }
    copyArray(a) { this.array.set(a); return this; }
    set(value, offset = 0) { this.array.set(value, offset); return this; }
    getX(i) { return this.array[i * this.itemSize]; }
    getY(i) { return this.array[i * this.itemSize + 1]; }
    getZ(i) { return this.array[i * this.itemSize + 2]; }
    getW(i) { return this.array[i * this.itemSize + 3]; }
    setX(i, x) { this.array[i * this.itemSize] = x; return this; }
    setY(i, y) { this.array[i * this.itemSize + 1] = y; return this; }
    setZ(i, z) { this.array[i * this.itemSize + 2] = z; return this; }
    setW(i, w) { this.array[i * this.itemSize + 3] = w; return this; }
    setXY(i, x, y) { const o = i * this.itemSize; this.array[o] = x; this.array[o + 1] = y; return this; }
    setXYZ(i, x, y, z) { const o = i * this.itemSize; this.array[o] = x; this.array[o + 1] = y; this.array[o + 2] = z; return this; }
    setXYZW(i, x, y, z, w) { const o = i * this.itemSize; this.array[o] = x; this.array[o + 1] = y; this.array[o + 2] = z; this.array[o + 3] = w; return this; }
  }
  const typed = Type => class extends BufferAttribute {
    constructor(array, itemSize, normalized) { super(new Type(array), itemSize, normalized); }
  };
  const Float32BufferAttribute = typed(Float32Array), Uint16BufferAttribute = typed(Uint16Array), Uint32BufferAttribute = typed(Uint32Array), Uint8BufferAttribute = typed(Uint8Array);
  class InstancedBufferAttribute extends BufferAttribute {
    constructor(array, itemSize, normalized, meshPerAttribute = 1) { super(array, itemSize, normalized); this.meshPerAttribute = meshPerAttribute; }
    copy(source) { super.copy(source); this.meshPerAttribute = source.meshPerAttribute; return this; }
  }

  class BufferGeometry extends Disposable {
    constructor() {
      super();
      this.index = null;
      this.attributes = {};
      this.groups = [];
      this.boundingBox = null;
      this.boundingSphere = null;
      this.drawRange = { start: 0, count: Infinity };
      this.userData = {};
      this.layoutVersion = 0;   // bumps when an attribute or the index is replaced
    }
    setAttribute(name, attribute) { this.attributes[name] = attribute; this.layoutVersion++; return this; }
    getAttribute(name) { return this.attributes[name]; }
    hasAttribute(name) { return this.attributes[name] !== undefined; }
    deleteAttribute(name) { delete this.attributes[name]; this.layoutVersion++; return this; }
    setIndex(index) {
      if (Array.isArray(index)) {
        let max = 0;
        for (const v of index) if (v > max) max = v;
        this.index = max > 65535 ? new Uint32BufferAttribute(index, 1) : new Uint16BufferAttribute(index, 1);
      } else this.index = index;
      this.layoutVersion++;
      return this;
    }
    getIndex() { return this.index; }
    addGroup(start, count, materialIndex = 0) { this.groups.push({ start, count, materialIndex }); }
    clearGroups() { this.groups = []; }
    setDrawRange(start, count) { this.drawRange.start = start; this.drawRange.count = count; }
    setFromPoints(points) {
      const a = [];
      for (const p of points) a.push(p.x, p.y, p.z || 0);
      return this.setAttribute('position', new Float32BufferAttribute(a, 3));
    }
    applyMatrix4(m) {
      const position = this.attributes.position, v = new Vector3();
      if (position) {
        for (let i = 0; i < position.count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(m); position.setXYZ(i, v.x, v.y, v.z); }
        position.needsUpdate = true;
      }
      const normal = this.attributes.normal;
      if (normal) {
        const n = new Matrix3().getNormalMatrix(m);
        for (let i = 0; i < normal.count; i++) { v.fromBufferAttribute(normal, i).applyMatrix3(n).normalize(); normal.setXYZ(i, v.x, v.y, v.z); }
        normal.needsUpdate = true;
      }
      if (this.boundingBox !== null) this.computeBoundingBox();
      if (this.boundingSphere !== null) this.computeBoundingSphere();
      return this;
    }
    rotateX(a) { return this.applyMatrix4(new Matrix4().makeRotationX(a)); }
    rotateY(a) { return this.applyMatrix4(new Matrix4().makeRotationY(a)); }
    rotateZ(a) { return this.applyMatrix4(new Matrix4().makeRotationZ(a)); }
    translate(x, y, z) { return this.applyMatrix4(new Matrix4().makeTranslation(x, y, z)); }
    scale(x, y, z) { return this.applyMatrix4(new Matrix4().makeScale(x, y, z)); }
    center() {
      this.computeBoundingBox();
      const c = this.boundingBox.getCenter(new Vector3()).negate();
      return this.translate(c.x, c.y, c.z);
    }
    computeBoundingBox() {
      if (this.boundingBox === null) this.boundingBox = new Box3();
      const box = this.boundingBox.makeEmpty(), position = this.attributes.position, v = new Vector3();
      if (position) for (let i = 0; i < position.count; i++) box.expandByPoint(v.fromBufferAttribute(position, i));
    }
    computeBoundingSphere() {
      if (this.boundingSphere === null) this.boundingSphere = new Sphere();
      const position = this.attributes.position;
      if (!position) return;
      const box = new Box3(), v = new Vector3();
      for (let i = 0; i < position.count; i++) box.expandByPoint(v.fromBufferAttribute(position, i));
      const c = box.getCenter(this.boundingSphere.center);
      let r = 0;
      for (let i = 0; i < position.count; i++) r = Math.max(r, c.distanceToSquared(v.fromBufferAttribute(position, i)));
      this.boundingSphere.radius = Math.sqrt(r);
    }
    computeVertexNormals() {
      const index = this.index, position = this.attributes.position;
      if (!position) return;
      let normal = this.attributes.normal;
      if (!normal) { normal = new BufferAttribute(new Float32Array(position.count * 3), 3); this.setAttribute('normal', normal); }
      else normal.array.fill(0);
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), cb = new Vector3(), ab = new Vector3(), n = new Vector3();
      const count = index ? index.count : position.count;
      for (let i = 0; i < count; i += 3) {
        const ids = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
        a.fromBufferAttribute(position, ids[0]); b.fromBufferAttribute(position, ids[1]); c.fromBufferAttribute(position, ids[2]);
        cb.subVectors(c, b); ab.subVectors(a, b); cb.cross(ab);
        for (const j of ids) { if (index) n.fromBufferAttribute(normal, j).add(cb); else n.copy(cb); normal.setXYZ(j, n.x, n.y, n.z); }
      }
      for (let i = 0; i < normal.count; i++) { n.fromBufferAttribute(normal, i).normalize(); normal.setXYZ(i, n.x, n.y, n.z); }
      normal.needsUpdate = true;
    }
    copy(source) {
      this.index = source.index ? source.index.clone() : null;
      this.attributes = {};
      for (const name in source.attributes) this.attributes[name] = source.attributes[name].clone();
      this.groups = source.groups.map(g => ({ ...g }));
      this.boundingBox = source.boundingBox ? source.boundingBox.clone() : null;
      this.boundingSphere = source.boundingSphere ? source.boundingSphere.clone() : null;
      this.drawRange = { ...source.drawRange };
      this.userData = source.userData;
      this.layoutVersion++;
      return this;
    }
    clone() { return new BufferGeometry().copy(this); }
  }

  class InstancedBufferGeometry extends BufferGeometry {
    constructor() { super(); this.instanceCount = Infinity; }
    copy(source) { super.copy(source); this.instanceCount = source.instanceCount; return this; }
    clone() { return new InstancedBufferGeometry().copy(this); }
  }

  // builds the shape generators' common output
  function finish(geometry, indices, positions, normals, uvs) {
    geometry.setIndex(indices);
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  }

  class BoxGeometry extends BufferGeometry {
    constructor(width = 1, height = 1, depth = 1, widthSegments = 1, heightSegments = 1, depthSegments = 1) {
      super();
      this.parameters = { width, height, depth, widthSegments, heightSegments, depthSegments };
      const indices = [], positions = [], normals = [], uvs = [];
      let vertices = 0, start = 0;
      const ws = Math.floor(widthSegments), hs = Math.floor(heightSegments), ds = Math.floor(depthSegments);
      const AXIS = { x: 0, y: 1, z: 2 };
      const plane = (u, v, w, udir, vdir, pw, ph, pd, gx, gy, materialIndex) => {
        const p = [0, 0, 0], n = [0, 0, 0], gx1 = gx + 1;
        let groupCount = 0;
        for (let iy = 0; iy <= gy; iy++) for (let ix = 0; ix <= gx; ix++) {
          p[AXIS[u]] = (ix * (pw / gx) - pw / 2) * udir; p[AXIS[v]] = (iy * (ph / gy) - ph / 2) * vdir; p[AXIS[w]] = pd / 2;
          n[AXIS[u]] = 0; n[AXIS[v]] = 0; n[AXIS[w]] = pd > 0 ? 1 : -1;
          positions.push(...p); normals.push(...n); uvs.push(ix / gx, 1 - iy / gy);
        }
        for (let iy = 0; iy < gy; iy++) for (let ix = 0; ix < gx; ix++) {
          const a = vertices + ix + gx1 * iy, b = vertices + ix + gx1 * (iy + 1), c = b + 1, d = a + 1;
          indices.push(a, b, d, b, c, d);
          groupCount += 6;
        }
        this.addGroup(start, groupCount, materialIndex);
        start += groupCount;
        vertices += gx1 * (gy + 1);
      };
      plane('z', 'y', 'x', -1, -1, depth, height, width, ds, hs, 0);
      plane('z', 'y', 'x', 1, -1, depth, height, -width, ds, hs, 1);
      plane('x', 'z', 'y', 1, 1, width, depth, height, ws, ds, 2);
      plane('x', 'z', 'y', 1, -1, width, depth, -height, ws, ds, 3);
      plane('x', 'y', 'z', 1, -1, width, height, depth, ws, hs, 4);
      plane('x', 'y', 'z', -1, -1, width, height, -depth, ws, hs, 5);
      finish(this, indices, positions, normals, uvs);
    }
  }

  class PlaneGeometry extends BufferGeometry {
    constructor(width = 1, height = 1, widthSegments = 1, heightSegments = 1) {
      super();
      this.parameters = { width, height, widthSegments, heightSegments };
      const gx = Math.floor(widthSegments), gy = Math.floor(heightSegments), gx1 = gx + 1;
      const indices = [], positions = [], normals = [], uvs = [];
      for (let iy = 0; iy <= gy; iy++) for (let ix = 0; ix <= gx; ix++) {
        positions.push(ix * (width / gx) - width / 2, -(iy * (height / gy) - height / 2), 0);
        normals.push(0, 0, 1);
        uvs.push(ix / gx, 1 - iy / gy);
      }
      for (let iy = 0; iy < gy; iy++) for (let ix = 0; ix < gx; ix++) {
        const a = ix + gx1 * iy, b = ix + gx1 * (iy + 1), c = b + 1, d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
      finish(this, indices, positions, normals, uvs);
    }
  }

  class SphereGeometry extends BufferGeometry {
    constructor(radius = 1, widthSegments = 8, heightSegments = 6, phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI) {
      super();
      this.parameters = { radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength };
      const ws = Math.max(3, Math.floor(widthSegments)), hs = Math.max(2, Math.floor(heightSegments));
      const thetaEnd = Math.min(thetaStart + thetaLength, Math.PI);
      const indices = [], positions = [], normals = [], uvs = [], grid = [], n = new Vector3();
      let index = 0;
      for (let iy = 0; iy <= hs; iy++) {
        const row = [], v = iy / hs;
        const uOffset = iy === 0 && thetaStart === 0 ? 0.5 / ws : iy === hs && thetaEnd === Math.PI ? -0.5 / ws : 0;
        for (let ix = 0; ix <= ws; ix++) {
          const u = ix / ws;
          const x = -radius * Math.cos(phiStart + u * phiLength) * Math.sin(thetaStart + v * thetaLength);
          const y = radius * Math.cos(thetaStart + v * thetaLength);
          const z = radius * Math.sin(phiStart + u * phiLength) * Math.sin(thetaStart + v * thetaLength);
          positions.push(x, y, z);
          n.set(x, y, z).normalize();
          normals.push(n.x, n.y, n.z);
          uvs.push(u + uOffset, 1 - v);
          row.push(index++);
        }
        grid.push(row);
      }
      for (let iy = 0; iy < hs; iy++) for (let ix = 0; ix < ws; ix++) {
        const a = grid[iy][ix + 1], b = grid[iy][ix], c = grid[iy + 1][ix], d = grid[iy + 1][ix + 1];
        if (iy !== 0 || thetaStart > 0) indices.push(a, b, d);
        if (iy !== hs - 1 || thetaEnd < Math.PI) indices.push(b, c, d);
      }
      finish(this, indices, positions, normals, uvs);
    }
  }

  class CylinderGeometry extends BufferGeometry {
    constructor(radiusTop = 1, radiusBottom = 1, height = 1, radialSegments = 8, heightSegments = 1, openEnded = false, thetaStart = 0, thetaLength = Math.PI * 2) {
      super();
      this.parameters = { radiusTop, radiusBottom, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength };
      radialSegments = Math.floor(radialSegments); heightSegments = Math.floor(heightSegments);
      const indices = [], positions = [], normals = [], uvs = [], rows = [], half = height / 2, n = new Vector3();
      let index = 0, start = 0;
      const slope = (radiusBottom - radiusTop) / height;
      let count = 0;
      for (let y = 0; y <= heightSegments; y++) {
        const row = [], v = y / heightSegments, radius = v * (radiusBottom - radiusTop) + radiusTop;
        for (let x = 0; x <= radialSegments; x++) {
          const u = x / radialSegments, theta = u * thetaLength + thetaStart, sin = Math.sin(theta), cos = Math.cos(theta);
          positions.push(radius * sin, -v * height + half, radius * cos);
          n.set(sin, slope, cos).normalize();
          normals.push(n.x, n.y, n.z);
          uvs.push(u, 1 - v);
          row.push(index++);
        }
        rows.push(row);
      }
      for (let x = 0; x < radialSegments; x++) for (let y = 0; y < heightSegments; y++) {
        const a = rows[y][x], b = rows[y + 1][x], c = rows[y + 1][x + 1], d = rows[y][x + 1];
        indices.push(a, b, d, b, c, d);
        count += 6;
      }
      this.addGroup(start, count, 0);
      start += count;
      const cap = top => {
        const radius = top ? radiusTop : radiusBottom, sign = top ? 1 : -1, centerStart = index;
        let capCount = 0;
        for (let x = 1; x <= radialSegments; x++) { positions.push(0, half * sign, 0); normals.push(0, sign, 0); uvs.push(0.5, 0.5); index++; }
        const centerEnd = index;
        for (let x = 0; x <= radialSegments; x++) {
          const theta = x / radialSegments * thetaLength + thetaStart, cos = Math.cos(theta), sin = Math.sin(theta);
          positions.push(radius * sin, half * sign, radius * cos);
          normals.push(0, sign, 0);
          uvs.push(cos * 0.5 + 0.5, sin * 0.5 * sign + 0.5);
          index++;
        }
        for (let x = 0; x < radialSegments; x++) {
          const c = centerStart + x, i = centerEnd + x;
          if (top) indices.push(i, i + 1, c); else indices.push(i + 1, i, c);
          capCount += 3;
        }
        this.addGroup(start, capCount, top ? 1 : 2);
        start += capCount;
      };
      if (!openEnded) { if (radiusTop > 0) cap(true); if (radiusBottom > 0) cap(false); }
      finish(this, indices, positions, normals, uvs);
    }
  }

  class RingGeometry extends BufferGeometry {
    constructor(innerRadius = 0.5, outerRadius = 1, thetaSegments = 8, phiSegments = 1, thetaStart = 0, thetaLength = Math.PI * 2) {
      super();
      this.parameters = { innerRadius, outerRadius, thetaSegments, phiSegments, thetaStart, thetaLength };
      thetaSegments = Math.max(3, thetaSegments); phiSegments = Math.max(1, phiSegments);
      const indices = [], positions = [], normals = [], uvs = [];
      let radius = innerRadius;
      for (let j = 0; j <= phiSegments; j++) {
        for (let i = 0; i <= thetaSegments; i++) {
          const a = thetaStart + i / thetaSegments * thetaLength, x = radius * Math.cos(a), y = radius * Math.sin(a);
          positions.push(x, y, 0); normals.push(0, 0, 1); uvs.push((x / outerRadius + 1) / 2, (y / outerRadius + 1) / 2);
        }
        radius += (outerRadius - innerRadius) / phiSegments;
      }
      for (let j = 0; j < phiSegments; j++) for (let i = 0; i < thetaSegments; i++) {
        const a = i + j * (thetaSegments + 1), b = a + thetaSegments + 1, c = b + 1, d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
      finish(this, indices, positions, normals, uvs);
    }
  }

  // the outline of a shape: edges where neighbouring faces differ by more than thresholdAngle degrees
  class EdgesGeometry extends BufferGeometry {
    constructor(geometry, thresholdAngle = 1) {
      super();
      const position = geometry.attributes.position, index = geometry.index;
      const count = index ? index.count : position.count;
      const key = v => Math.round(v.x * 1e4) + ',' + Math.round(v.y * 1e4) + ',' + Math.round(v.z * 1e4);
      const edges = new Map(), out = [], limit = Math.cos(thresholdAngle * Math.PI / 180);
      for (let i = 0; i < count; i += 3) {
        const p = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(position, index ? index.getX(i + k) : i + k));
        const normal = new Vector3().subVectors(p[2], p[1]).cross(new Vector3().subVectors(p[0], p[1])).normalize();
        const keys = p.map(key);
        if (keys[0] === keys[1] || keys[1] === keys[2] || keys[2] === keys[0]) continue;
        for (let k = 0; k < 3; k++) {
          const a = keys[k], b = keys[(k + 1) % 3], other = edges.get(b + '_' + a);
          if (other) { if (normal.dot(other.normal) <= limit) out.push(...other.points); other.done = true; }
          else edges.set(a + '_' + b, { normal, points: [p[k].x, p[k].y, p[k].z, p[(k + 1) % 3].x, p[(k + 1) % 3].y, p[(k + 1) % 3].z] });
        }
      }
      for (const e of edges.values()) if (!e.done) out.push(...e.points);
      this.setAttribute('position', new Float32BufferAttribute(out, 3));
    }
  }

  // ---------- textures ----------
  class Texture extends Disposable {
    constructor(image, mapping, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping, magFilter = THREE.LinearFilter,
      minFilter = THREE.LinearMipmapLinearFilter, format = THREE.RGBAFormat, type = THREE.UnsignedByteType, anisotropy = 1) {
      super();
      this.name = '';
      this.image = image;
      this.wrapS = wrapS; this.wrapT = wrapT;
      this.magFilter = magFilter; this.minFilter = minFilter;
      this.format = format; this.type = type; this.anisotropy = anisotropy;
      this.offset = new Vector2(); this.repeat = new Vector2(1, 1); this.center = new Vector2(); this.rotation = 0;
      this.generateMipmaps = true; this.premultiplyAlpha = false; this.flipY = true; this.unpackAlignment = 4;
      this.encoding = THREE.LinearEncoding;
      this.version = 0;
      this.userData = {};
    }
    set needsUpdate(v) { if (v === true) this.version++; }
    copy(s) {
      this.name = s.name; this.image = s.image; this.wrapS = s.wrapS; this.wrapT = s.wrapT; this.magFilter = s.magFilter; this.minFilter = s.minFilter;
      this.format = s.format; this.type = s.type; this.anisotropy = s.anisotropy;
      this.offset.copy(s.offset); this.repeat.copy(s.repeat); this.center.copy(s.center); this.rotation = s.rotation;
      this.generateMipmaps = s.generateMipmaps; this.premultiplyAlpha = s.premultiplyAlpha; this.flipY = s.flipY;
      this.unpackAlignment = s.unpackAlignment; this.encoding = s.encoding;
      return this;
    }
    clone() { const t = new this.constructor().copy(this); if (t.image) t.version++; return t; }
  }
  class CanvasTexture extends Texture {
    constructor(canvas, ...rest) { super(canvas, ...rest); if (canvas) this.version = 1; }
  }
  class DataTexture extends Texture {
    constructor(data = null, width = 1, height = 1, format, type, mapping, wrapS, wrapT, magFilter = THREE.NearestFilter, minFilter = THREE.NearestFilter, anisotropy) {
      super(null, mapping, wrapS, wrapT, magFilter, minFilter, format, type, anisotropy);
      this.image = { data, width, height };
      this.generateMipmaps = false; this.flipY = false; this.unpackAlignment = 1;
    }
  }
  class DepthTexture extends Texture {
    constructor(width, height, type = THREE.UnsignedShortType) {
      super(null, undefined, undefined, undefined, THREE.NearestFilter, THREE.NearestFilter, THREE.DepthFormat, type);
      this.image = { width, height };
      this.flipY = false; this.generateMipmaps = false;
    }
  }

  class WebGLRenderTarget extends Disposable {
    constructor(width, height, options = {}) {
      super();
      this.width = width; this.height = height;
      this.texture = new Texture({ width, height }, undefined, options.wrapS, options.wrapT, options.magFilter,
        options.minFilter !== undefined ? options.minFilter : THREE.LinearFilter, options.format, options.type, options.anisotropy);
      this.texture.generateMipmaps = options.generateMipmaps !== undefined ? options.generateMipmaps : false;
      this.texture.flipY = false;
      this.texture.isTargetTexture = true;
      this.depthBuffer = options.depthBuffer !== undefined ? options.depthBuffer : true;
      this.stencilBuffer = options.stencilBuffer === true;
      this.depthTexture = options.depthTexture || null;
      this.viewport = new Vector4(0, 0, width, height);
      this.scissor = new Vector4(0, 0, width, height);
      this.scissorTest = false;
    }
    setSize(width, height) {
      if (this.width !== width || this.height !== height) {
        this.width = width; this.height = height;
        this.texture.image.width = width; this.texture.image.height = height;
        this.dispose();   // reallocated on next use
      }
      this.viewport.set(0, 0, width, height);
      this.scissor.set(0, 0, width, height);
    }
  }

  // ---------- materials ----------
  const cloneValue = v => (v && typeof v.clone === 'function' && (v.isColor || v.isVector2 || v.isVector3 || v.isVector4 || v.isMatrix3 || v.isMatrix4 || v.isTexture)) ? v.clone()
    : Array.isArray(v) ? v.slice() : v;
  const UniformsUtils = {
    clone(source) {
      const out = {};
      for (const name in source) {
        out[name] = {};
        for (const key in source[name]) out[name][key] = cloneValue(source[name][key]);
      }
      return out;
    },
    merge(list) {
      const out = {};
      for (const u of list) Object.assign(out, UniformsUtils.clone(u));
      return out;
    },
  };
  const UniformsLib = {
    fog: { fogDensity: { value: 0.00025 }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogColor: { value: new Color(0xffffff) } },
  };

  class Material extends Disposable {
    constructor() {
      super();
      Object.assign(this, {
        name: '', fog: true, blending: THREE.NormalBlending, side: THREE.FrontSide, vertexColors: false, opacity: 1, transparent: false,
        depthFunc: THREE.LessEqualDepth, depthTest: true, depthWrite: true, colorWrite: true, polygonOffset: false, polygonOffsetFactor: 0,
        polygonOffsetUnits: 0, alphaTest: 0, premultipliedAlpha: false, wireframe: false, visible: true, toneMapped: true, version: 0,
      });
      this.userData = {};
      this.defines = undefined;
    }
    set needsUpdate(v) { if (v === true) this.version++; }
    setValues(values = {}) {
      for (const key in values) {
        const value = values[key];
        if (value === undefined) continue;
        const current = this[key];
        if (current && current.isColor) current.set(value);
        else this[key] = value;
      }
      return this;
    }
    copy(source) {
      for (const key of Object.keys(source)) {
        if (key === 'id' || key === 'onDispose' || key === 'version' || key === 'uniforms') continue;
        const v = source[key];
        if (v && v.isColor) this[key].copy(v);
        else if (key === 'userData') this[key] = JSON.parse(JSON.stringify(v));
        else if (key === 'defines') this[key] = v ? { ...v } : v;
        else this[key] = v;
      }
      return this;
    }
    clone() { return new this.constructor().copy(this); }
  }

  class MeshBasicMaterial extends Material {
    constructor(values) { super(); this.color = new Color(0xffffff); this.map = null; this.setValues(values); }
  }
  class MeshDepthMaterial extends Material {
    constructor(values) { super(); this.map = null; this.fog = false; this.setValues(values); }
  }
  class SpriteMaterial extends Material {
    constructor(values) { super(); this.color = new Color(0xffffff); this.map = null; this.rotation = 0; this.sizeAttenuation = true; this.transparent = true; this.setValues(values); }
  }
  class PointsMaterial extends Material {
    constructor(values) { super(); this.color = new Color(0xffffff); this.map = null; this.size = 1; this.sizeAttenuation = true; this.setValues(values); }
  }
  class LineBasicMaterial extends Material {
    constructor(values) { super(); this.color = new Color(0xffffff); this.linewidth = 1; this.setValues(values); }
  }
  class ShaderMaterial extends Material {
    constructor(values) {
      super();
      this.defines = {};
      this.uniforms = {};
      this.vertexShader = 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
      this.fragmentShader = 'void main() { gl_FragColor = vec4(1.0); }';
      this.fog = false;
      this.extensions = {};
      this.setValues(values);
    }
    copy(source) {
      super.copy(source);
      this.uniforms = UniformsUtils.clone(source.uniforms);
      return this;
    }
  }

  const flags = {
    Object3D: 'isObject3D', Group: 'isGroup', Scene: 'isScene', Mesh: 'isMesh', InstancedMesh: 'isInstancedMesh', Line: 'isLine', LineSegments: 'isLineSegments',
    Points: 'isPoints', Sprite: 'isSprite', Camera: 'isCamera', PerspectiveCamera: 'isPerspectiveCamera', OrthographicCamera: 'isOrthographicCamera',
    BufferAttribute: 'isBufferAttribute', InstancedBufferAttribute: 'isInstancedBufferAttribute', BufferGeometry: 'isBufferGeometry',
    InstancedBufferGeometry: 'isInstancedBufferGeometry', Texture: 'isTexture', DataTexture: 'isDataTexture', DepthTexture: 'isDepthTexture',
    Material: 'isMaterial', MeshBasicMaterial: 'isMeshBasicMaterial', MeshDepthMaterial: 'isMeshDepthMaterial', SpriteMaterial: 'isSpriteMaterial',
    PointsMaterial: 'isPointsMaterial', LineBasicMaterial: 'isLineBasicMaterial', ShaderMaterial: 'isShaderMaterial', Fog: 'isFog',
  };
  const classes = {
    Layers, Object3D, Group, Scene, Fog, Mesh, InstancedMesh, Line, LineSegments, Points, Sprite, Camera, PerspectiveCamera, OrthographicCamera,
    BufferAttribute, Float32BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute, Uint8BufferAttribute, InstancedBufferAttribute,
    BufferGeometry, InstancedBufferGeometry, BoxGeometry, PlaneGeometry, SphereGeometry, CylinderGeometry, RingGeometry, EdgesGeometry,
    Texture, CanvasTexture, DataTexture, DepthTexture, WebGLRenderTarget,
    Material, MeshBasicMaterial, MeshDepthMaterial, SpriteMaterial, PointsMaterial, LineBasicMaterial, ShaderMaterial,
  };
  for (const name in flags) classes[name].prototype[flags[name]] = true;
  Object.assign(THREE, classes, { UniformsUtils, UniformsLib });
})();
