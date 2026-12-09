'use strict';
// ================= ENGINE: constants and math =================
const THREE = {};   // the game's existing code addresses the engine by this name

Object.assign(THREE, {
  FrontSide: 0, BackSide: 1, DoubleSide: 2,
  NoBlending: 0, NormalBlending: 1, AdditiveBlending: 2,
  NeverDepth: 0, AlwaysDepth: 1, LessDepth: 2, LessEqualDepth: 3, EqualDepth: 4,
  RepeatWrapping: 1000, ClampToEdgeWrapping: 1001, MirroredRepeatWrapping: 1002,
  NearestFilter: 1003, NearestMipmapNearestFilter: 1004, NearestMipmapLinearFilter: 1005,
  LinearFilter: 1006, LinearMipmapNearestFilter: 1007, LinearMipmapLinearFilter: 1008,
  UnsignedByteType: 1009, UnsignedShortType: 1012, UnsignedIntType: 1014, FloatType: 1015, HalfFloatType: 1016,
  RGBFormat: 1022, RGBAFormat: 1023, LuminanceFormat: 1024, DepthFormat: 1026, RedFormat: 1028,
  StaticDrawUsage: 35044, DynamicDrawUsage: 35048,
  LinearEncoding: 3000,
});

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

class Vector2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  set(x, y) { this.x = x; this.y = y; return this; }
  setScalar(s) { this.x = this.y = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; return this; }
  clone() { return new Vector2(this.x, this.y); }
  add(v) { this.x += v.x; this.y += v.y; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; return this; }
  length() { return Math.hypot(this.x, this.y); }
  normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
  equals(v) { return v.x === this.x && v.y === this.y; }
}

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z = this.z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = this.y = this.z = s; return this; }
  setX(v) { this.x = v; return this; }
  setY(v) { this.y = v; return this; }
  setZ(v) { this.z = v; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addScalar(s) { this.x += s; this.y += s; this.z += s; return this; }
  addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  divide(v) { this.x /= v.x; this.y /= v.y; this.z /= v.z; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v) { return this.crossVectors(this, v); }
  crossVectors(a, b) {
    const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
    this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx;
    return this;
  }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
  setLength(l) { return this.normalize().multiplyScalar(l); }
  distanceTo(v) { return Math.sqrt(this.distanceToSquared(v)); }
  distanceToSquared(v) { const x = this.x - v.x, y = this.y - v.y, z = this.z - v.z; return x * x + y * y + z * z; }
  angleTo(v) { const d = Math.sqrt(this.lengthSq() * v.lengthSq()); return d ? Math.acos(clampN(this.dot(v) / d, -1, 1)) : Math.PI / 2; }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
  reflect(n) { const d = 2 * this.dot(n); this.x -= n.x * d; this.y -= n.y * d; this.z -= n.z * d; return this; }
  min(v) { this.x = Math.min(this.x, v.x); this.y = Math.min(this.y, v.y); this.z = Math.min(this.z, v.z); return this; }
  max(v) { this.x = Math.max(this.x, v.x); this.y = Math.max(this.y, v.y); this.z = Math.max(this.z, v.z); return this; }
  floor() { this.x = Math.floor(this.x); this.y = Math.floor(this.y); this.z = Math.floor(this.z); return this; }
  round() { this.x = Math.round(this.x); this.y = Math.round(this.y); this.z = Math.round(this.z); return this; }
  equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z; }
  applyMatrix3(m) {
    const x = this.x, y = this.y, z = this.z, e = m.elements;
    this.x = e[0] * x + e[3] * y + e[6] * z; this.y = e[1] * x + e[4] * y + e[7] * z; this.z = e[2] * x + e[5] * y + e[8] * z;
    return this;
  }
  applyMatrix4(m) {
    const x = this.x, y = this.y, z = this.z, e = m.elements, w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
    return this;
  }
  transformDirection(m) {
    const x = this.x, y = this.y, z = this.z, e = m.elements;
    this.x = e[0] * x + e[4] * y + e[8] * z; this.y = e[1] * x + e[5] * y + e[9] * z; this.z = e[2] * x + e[6] * y + e[10] * z;
    return this.normalize();
  }
  applyQuaternion(q) {
    const x = this.x, y = this.y, z = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
    this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return this;
  }
  applyEuler(e) { return this.applyQuaternion(new Quaternion().setFromEuler(e)); }
  applyAxisAngle(axis, angle) { return this.applyQuaternion(new Quaternion().setFromAxisAngle(axis, angle)); }
  project(camera) { return this.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); }
  unproject(camera) { return this.applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld); }
  setFromMatrixPosition(m) { const e = m.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; return this; }
  setFromMatrixColumn(m, i) { return this.fromArray(m.elements, i * 4); }
  fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; return this; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
  fromBufferAttribute(attr, i) { this.x = attr.getX(i); this.y = attr.getY(i); this.z = attr.getZ(i); return this; }
}

class Vector4 {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  setScalar(s) { this.x = this.y = this.z = this.w = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w !== undefined ? v.w : 1; return this; }
  clone() { return new Vector4(this.x, this.y, this.z, this.w); }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; this.w *= s; return this; }
  applyMatrix4(m) {
    const x = this.x, y = this.y, z = this.z, w = this.w, e = m.elements;
    this.x = e[0] * x + e[4] * y + e[8] * z + e[12] * w;
    this.y = e[1] * x + e[5] * y + e[9] * z + e[13] * w;
    this.z = e[2] * x + e[6] * y + e[10] * z + e[14] * w;
    this.w = e[3] * x + e[7] * y + e[11] * z + e[15] * w;
    return this;
  }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z + this.w * v.w; }
  equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z && v.w === this.w; }
}

class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this._x = x; this._y = y; this._z = z; this._w = w; this.changed = null; }
  get x() { return this._x; } set x(v) { this._x = v; this._notify(); }
  get y() { return this._y; } set y(v) { this._y = v; this._notify(); }
  get z() { return this._z; } set z(v) { this._z = v; this._notify(); }
  get w() { return this._w; } set w(v) { this._w = v; this._notify(); }
  _notify() { if (this.changed) this.changed(); }
  set(x, y, z, w) { this._x = x; this._y = y; this._z = z; this._w = w; this._notify(); return this; }
  identity() { return this.set(0, 0, 0, 1); }
  copy(q) { return this.set(q.x, q.y, q.z, q.w); }
  clone() { return new Quaternion(this._x, this._y, this._z, this._w); }
  equals(q) { return q._x === this._x && q._y === this._y && q._z === this._z && q._w === this._w; }
  setFromEuler(e, notify = true) {
    const c1 = Math.cos(e._x / 2), c2 = Math.cos(e._y / 2), c3 = Math.cos(e._z / 2);
    const s1 = Math.sin(e._x / 2), s2 = Math.sin(e._y / 2), s3 = Math.sin(e._z / 2);
    // sign of the second term in x, y, z, w for each rotation order
    const [a, b, c, d] = Quaternion.ORDER_SIGNS[e._order] || Quaternion.ORDER_SIGNS.XYZ;
    this._x = s1 * c2 * c3 + a * c1 * s2 * s3;
    this._y = c1 * s2 * c3 + b * s1 * c2 * s3;
    this._z = c1 * c2 * s3 + c * s1 * s2 * c3;
    this._w = c1 * c2 * c3 + d * s1 * s2 * s3;
    if (notify) this._notify();
    return this;
  }
  setFromAxisAngle(axis, angle) {
    const s = Math.sin(angle / 2);
    return this.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(angle / 2));
  }
  setFromRotationMatrix(m) {
    const e = m.elements, m11 = e[0], m12 = e[4], m13 = e[8], m21 = e[1], m22 = e[5], m23 = e[9], m31 = e[2], m32 = e[6], m33 = e[10];
    const trace = m11 + m22 + m33;
    let s;
    if (trace > 0) { s = 0.5 / Math.sqrt(trace + 1); return this.set((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s); }
    if (m11 > m22 && m11 > m33) { s = 2 * Math.sqrt(1 + m11 - m22 - m33); return this.set(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s); }
    if (m22 > m33) { s = 2 * Math.sqrt(1 + m22 - m11 - m33); return this.set((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s); }
    s = 2 * Math.sqrt(1 + m33 - m11 - m22);
    return this.set((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s);
  }
  setFromUnitVectors(a, b) {
    let r = a.dot(b) + 1;
    if (r < 1e-6) {
      r = 0;
      if (Math.abs(a.x) > Math.abs(a.z)) this.set(-a.y, a.x, 0, r); else this.set(0, -a.z, a.y, r);
    } else this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r);
    return this.normalize();
  }
  normalize() {
    const l = Math.hypot(this._x, this._y, this._z, this._w);
    return l ? this.set(this._x / l, this._y / l, this._z / l, this._w / l) : this.identity();
  }
  invert() { return this.set(-this._x, -this._y, -this._z, this._w); }
  multiplyQuaternions(a, b) {
    const ax = a._x, ay = a._y, az = a._z, aw = a._w, bx = b._x, by = b._y, bz = b._z, bw = b._w;
    return this.set(ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz,
      az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz);
  }
  multiply(q) { return this.multiplyQuaternions(this, q); }
  premultiply(q) { return this.multiplyQuaternions(q, this); }
  slerp(q, t) {
    let cos = this._w * q._w + this._x * q._x + this._y * q._y + this._z * q._z;
    const sign = cos < 0 ? -1 : 1;
    cos *= sign;
    let a = 1 - t, b = t * sign;
    if (cos < 0.9995) { const angle = Math.acos(cos), sin = Math.sin(angle); a = Math.sin((1 - t) * angle) / sin; b = Math.sin(t * angle) / sin * sign; }
    return this.set(this._x * a + q._x * b, this._y * a + q._y * b, this._z * a + q._z * b, this._w * a + q._w * b).normalize();
  }
}

Quaternion.ORDER_SIGNS = { XYZ: [1, -1, 1, -1], YXZ: [1, -1, -1, 1], ZXY: [-1, 1, 1, -1], ZYX: [-1, 1, -1, 1], YZX: [1, 1, -1, -1], XZY: [-1, -1, 1, 1] };

class Euler {
  constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this._x = x; this._y = y; this._z = z; this._order = order; this.changed = null; }
  get x() { return this._x; } set x(v) { this._x = v; this._notify(); }
  get y() { return this._y; } set y(v) { this._y = v; this._notify(); }
  get z() { return this._z; } set z(v) { this._z = v; this._notify(); }
  get order() { return this._order; } set order(v) { this._order = v; this._notify(); }
  _notify() { if (this.changed) this.changed(); }
  set(x, y, z, order = this._order) { this._x = x; this._y = y; this._z = z; this._order = order; this._notify(); return this; }
  copy(e) { return this.set(e._x, e._y, e._z, e._order); }
  clone() { return new Euler(this._x, this._y, this._z, this._order); }
  equals(e) { return e._x === this._x && e._y === this._y && e._z === this._z && e._order === this._order; }
  setFromRotationMatrix(m, order = this._order, notify = true) {
    const e = m.elements, m11 = e[0], m12 = e[4], m13 = e[8], m21 = e[1], m22 = e[5], m23 = e[9], m31 = e[2], m32 = e[6], m33 = e[10];
    const lim = 0.9999999, c = v => clampN(v, -1, 1);
    if (order === 'YXZ') {
      this._x = Math.asin(-c(m23));
      if (Math.abs(m23) < lim) { this._y = Math.atan2(m13, m33); this._z = Math.atan2(m21, m22); }
      else { this._y = Math.atan2(-m31, m11); this._z = 0; }
    } else if (order === 'ZXY') {
      this._x = Math.asin(c(m32));
      if (Math.abs(m32) < lim) { this._y = Math.atan2(-m31, m33); this._z = Math.atan2(-m12, m22); }
      else { this._y = 0; this._z = Math.atan2(m21, m11); }
    } else if (order === 'ZYX') {
      this._y = Math.asin(-c(m31));
      if (Math.abs(m31) < lim) { this._x = Math.atan2(m32, m33); this._z = Math.atan2(m21, m11); }
      else { this._x = 0; this._z = Math.atan2(-m12, m22); }
    } else if (order === 'YZX') {
      this._z = Math.asin(c(m21));
      if (Math.abs(m21) < lim) { this._x = Math.atan2(-m23, m22); this._y = Math.atan2(-m31, m11); }
      else { this._x = 0; this._y = Math.atan2(m13, m33); }
    } else if (order === 'XZY') {
      this._z = Math.asin(-c(m12));
      if (Math.abs(m12) < lim) { this._x = Math.atan2(m32, m22); this._y = Math.atan2(m13, m11); }
      else { this._x = Math.atan2(-m23, m33); this._y = 0; }
    } else {
      this._y = Math.asin(c(m13));
      if (Math.abs(m13) < lim) { this._x = Math.atan2(-m23, m33); this._z = Math.atan2(-m12, m11); }
      else { this._x = Math.atan2(m32, m22); this._z = 0; }
    }
    this._order = order;
    if (notify) this._notify();
    return this;
  }
  setFromQuaternion(q, order, notify) { return this.setFromRotationMatrix(new Matrix4().makeRotationFromQuaternion(q), order, notify); }
}

class Matrix3 {
  constructor() { this.elements = [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
  getNormalMatrix(m4) {
    const e = m4.elements, a = e[0], b = e[1], c = e[2], d = e[4], f = e[5], g = e[6], h = e[8], i = e[9], j = e[10];
    const t1 = j * f - g * i, t2 = g * h - j * d, t3 = i * d - f * h, det = a * t1 + b * t2 + c * t3, o = this.elements;
    if (!det) { o.fill(0); return this; }
    const k = 1 / det;   // inverse transpose of the upper 3x3
    o[0] = t1 * k; o[1] = t2 * k; o[2] = t3 * k;
    o[3] = (c * i - j * b) * k; o[4] = (j * a - c * h) * k; o[5] = (b * h - i * a) * k;
    o[6] = (g * b - c * f) * k; o[7] = (c * d - g * a) * k; o[8] = (f * a - b * d) * k;
    return this;
  }
  clone() { const m = new Matrix3(); m.elements = this.elements.slice(); return m; }
}

class Matrix4 {
  constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44) {
    const e = this.elements;
    e[0] = n11; e[4] = n12; e[8] = n13; e[12] = n14; e[1] = n21; e[5] = n22; e[9] = n23; e[13] = n24;
    e[2] = n31; e[6] = n32; e[10] = n33; e[14] = n34; e[3] = n41; e[7] = n42; e[11] = n43; e[15] = n44;
    return this;
  }
  identity() { return this.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
  copy(m) { for (let i = 0; i < 16; i++) this.elements[i] = m.elements[i]; return this; }
  clone() { return new Matrix4().copy(this); }
  fromArray(a, o = 0) { for (let i = 0; i < 16; i++) this.elements[i] = a[i + o]; return this; }
  equals(m) { for (let i = 0; i < 16; i++) if (this.elements[i] !== m.elements[i]) return false; return true; }
  toArray(a = [], o = 0) { for (let i = 0; i < 16; i++) a[o + i] = this.elements[i]; return a; }
  multiplyMatrices(a, b) {
    const x = a.elements, y = b.elements, o = this.elements;
    const a0 = x[0], a1 = x[1], a2 = x[2], a3 = x[3], a4 = x[4], a5 = x[5], a6 = x[6], a7 = x[7], a8 = x[8], a9 = x[9], a10 = x[10], a11 = x[11], a12 = x[12], a13 = x[13], a14 = x[14], a15 = x[15];
    for (let c = 0; c < 16; c += 4) {
      const b0 = y[c], b1 = y[c + 1], b2 = y[c + 2], b3 = y[c + 3];
      o[c] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
      o[c + 1] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
      o[c + 2] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
      o[c + 3] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
    }
    return this;
  }
  multiply(m) { return this.multiplyMatrices(this, m); }
  premultiply(m) { return this.multiplyMatrices(m, this); }
  multiplyScalar(s) { for (let i = 0; i < 16; i++) this.elements[i] *= s; return this; }
  determinant() {
    const e = this.elements, a = e[0], b = e[4], c = e[8], d = e[12], f = e[1], g = e[5], h = e[9], i = e[13], j = e[2], k = e[6], l = e[10], m = e[14], n = e[3], o = e[7], p = e[11], q = e[15];
    return n * (+d * h * k - c * i * k - d * g * l + b * i * l + c * g * m - b * h * m)
      + o * (+a * h * m - a * i * l + d * f * l - c * f * m + c * i * j - d * h * j)
      + p * (+a * i * k - a * g * m - d * f * k + b * f * m + d * g * j - b * i * j)
      + q * (-c * g * j - a * h * k + a * g * l + c * f * k - b * f * l + b * h * j);
  }
  invert() {
    const e = this.elements, n11 = e[0], n21 = e[1], n31 = e[2], n41 = e[3], n12 = e[4], n22 = e[5], n32 = e[6], n42 = e[7], n13 = e[8], n23 = e[9], n33 = e[10], n43 = e[11], n14 = e[12], n24 = e[13], n34 = e[14], n44 = e[15];
    const t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44;
    const t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44;
    const t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44;
    const t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
    const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
    if (!det) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const k = 1 / det;
    e[0] = t11 * k;
    e[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * k;
    e[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * k;
    e[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * k;
    e[4] = t12 * k;
    e[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * k;
    e[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * k;
    e[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * k;
    e[8] = t13 * k;
    e[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * k;
    e[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * k;
    e[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * k;
    e[12] = t14 * k;
    e[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * k;
    e[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * k;
    e[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * k;
    return this;
  }
  transpose() {
    const e = this.elements, swap = (a, b) => { const t = e[a]; e[a] = e[b]; e[b] = t; };
    swap(1, 4); swap(2, 8); swap(6, 9); swap(3, 12); swap(7, 13); swap(11, 14);
    return this;
  }
  setPosition(x, y, z) {
    const e = this.elements;
    if (x.isVector3 || typeof x === 'object') { e[12] = x.x; e[13] = x.y; e[14] = x.z; } else { e[12] = x; e[13] = y; e[14] = z; }
    return this;
  }
  scale(v) { const e = this.elements; for (let i = 0; i < 4; i++) { e[i] *= v.x; e[4 + i] *= v.y; e[8 + i] *= v.z; } return this; }
  makeTranslation(x, y, z) { return this.set(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1); }
  makeScale(x, y, z) { return this.set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1); }
  makeRotationX(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1); }
  makeRotationY(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1); }
  makeRotationZ(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
  makeRotationAxis(axis, a) { return this.makeRotationFromQuaternion(new Quaternion().setFromAxisAngle(axis, a)); }
  makeRotationFromQuaternion(q) { return this.compose({ x: 0, y: 0, z: 0 }, q, { x: 1, y: 1, z: 1 }); }
  makeRotationFromEuler(e) { return this.makeRotationFromQuaternion(new Quaternion().setFromEuler(e)); }
  makeBasis(x, y, z) { return this.set(x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, 0, 0, 0, 1); }
  extractRotation(m) {
    const e = this.elements, me = m.elements;
    for (let c = 0; c < 3; c++) {
      const k = 1 / (Math.hypot(me[c * 4], me[c * 4 + 1], me[c * 4 + 2]) || 1);
      e[c * 4] = me[c * 4] * k; e[c * 4 + 1] = me[c * 4 + 1] * k; e[c * 4 + 2] = me[c * 4 + 2] * k; e[c * 4 + 3] = 0;
    }
    e[12] = e[13] = e[14] = 0; e[15] = 1;
    return this;
  }
  lookAt(eye, target, up) {
    const z = new Vector3().subVectors(eye, target);
    if (!z.lengthSq()) z.z = 1;
    z.normalize();
    const x = new Vector3().crossVectors(up, z);
    if (!x.lengthSq()) { if (Math.abs(up.z) === 1) z.x += 0.0001; else z.z += 0.0001; z.normalize(); x.crossVectors(up, z); }
    x.normalize();
    const y = new Vector3().crossVectors(z, x), e = this.elements;
    e[0] = x.x; e[4] = y.x; e[8] = z.x; e[1] = x.y; e[5] = y.y; e[9] = z.y; e[2] = x.z; e[6] = y.z; e[10] = z.z;
    return this;
  }
  compose(p, q, s) {
    const e = this.elements, x = q.x, y = q.y, z = q.z, w = q.w, x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    e[0] = (1 - (yy + zz)) * s.x; e[1] = (xy + wz) * s.x; e[2] = (xz - wy) * s.x; e[3] = 0;
    e[4] = (xy - wz) * s.y; e[5] = (1 - (xx + zz)) * s.y; e[6] = (yz + wx) * s.y; e[7] = 0;
    e[8] = (xz + wy) * s.z; e[9] = (yz - wx) * s.z; e[10] = (1 - (xx + yy)) * s.z; e[11] = 0;
    e[12] = p.x; e[13] = p.y; e[14] = p.z; e[15] = 1;
    return this;
  }
  decompose(p, q, s) {
    const e = this.elements;
    let sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
    if (this.determinant() < 0) sx = -sx;
    p.x = e[12]; p.y = e[13]; p.z = e[14];
    const m = this.clone(), n = m.elements;
    for (let i = 0; i < 3; i++) { n[i] /= sx; n[4 + i] /= sy; n[8 + i] /= sz; }
    q.setFromRotationMatrix(m);
    s.x = sx; s.y = sy; s.z = sz;
    return this;
  }
  getMaxScaleOnAxis() {
    const e = this.elements;
    return Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
  }
  makePerspective(left, right, top, bottom, near, far) {
    return this.set(2 * near / (right - left), 0, (right + left) / (right - left), 0, 0, 2 * near / (top - bottom), (top + bottom) / (top - bottom), 0,
      0, 0, -(far + near) / (far - near), -2 * far * near / (far - near), 0, 0, -1, 0);
  }
  makeOrthographic(left, right, top, bottom, near, far) {
    const w = 1 / (right - left), h = 1 / (top - bottom), p = 1 / (far - near);
    return this.set(2 * w, 0, 0, -(right + left) * w, 0, 2 * h, 0, -(top + bottom) * h, 0, 0, -2 * p, -(far + near) * p, 0, 0, 0, 1);
  }
}

class Color {
  constructor(r, g, b) { this.r = 1; this.g = 1; this.b = 1; if (r !== undefined) { if (g === undefined) this.set(r); else this.setRGB(r, g, b); } }
  set(v) {
    if (v && v.isColor) return this.copy(v);
    if (typeof v === 'number') return this.setHex(v);
    return this.setStyle(v);
  }
  setStyle(s) {
    let m;
    if ((m = /^#([0-9a-f]{6})$/i.exec(s))) return this.setHex(parseInt(m[1], 16));
    if ((m = /^#([0-9a-f]{3})$/i.exec(s))) return this.setHex(parseInt([...m[1]].map(c => c + c).join(''), 16));
    if ((m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s))) return this.setRGB(m[1] / 255, m[2] / 255, m[3] / 255);
    if ((m = /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/.exec(s))) return this.setHSL(m[1] / 360, m[2] / 100, m[3] / 100);
    const c = document.createElement('canvas').getContext('2d');
    c.fillStyle = s;
    return /^#/.test(c.fillStyle) ? this.setHex(parseInt(c.fillStyle.slice(1), 16)) : this;
  }
  setHex(h) { h = Math.floor(h); this.r = (h >> 16 & 255) / 255; this.g = (h >> 8 & 255) / 255; this.b = (h & 255) / 255; return this; }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  setScalar(s) { this.r = this.g = this.b = s; return this; }
  setHSL(h, s, l) {
    h = ((h % 1) + 1) % 1; s = clampN(s, 0, 1); l = clampN(l, 0, 1);
    if (!s) return this.setScalar(l);
    const p = l <= 0.5 ? l * (1 + s) : l + s - l * s, q = 2 * l - p;
    const f = t => { t = ((t % 1) + 1) % 1; return t < 1 / 6 ? q + (p - q) * 6 * t : t < 1 / 2 ? p : t < 2 / 3 ? q + (p - q) * 6 * (2 / 3 - t) : q; };
    return this.setRGB(f(h + 1 / 3), f(h), f(h - 1 / 3));
  }
  getHSL(out = {}) {
    const r = this.r, g = this.g, b = this.b, max = Math.max(r, g, b), min = Math.min(r, g, b), l = (min + max) / 2;
    let h = 0, s = 0;
    if (min !== max) {
      const d = max - min;
      s = l <= 0.5 ? d / (max + min) : d / (2 - max - min);
      h = (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
    }
    out.h = h; out.s = s; out.l = l;
    return out;
  }
  offsetHSL(h, s, l) { const c = this.getHSL(); return this.setHSL(c.h + h, c.s + s, c.l + l); }
  getHex() { return clampN(this.r * 255, 0, 255) << 16 ^ clampN(this.g * 255, 0, 255) << 8 ^ clampN(this.b * 255, 0, 255) << 0; }
  getHexString() { return ('000000' + this.getHex().toString(16)).slice(-6); }
  getStyle() { return 'rgb(' + (this.r * 255 | 0) + ',' + (this.g * 255 | 0) + ',' + (this.b * 255 | 0) + ')'; }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { return new this.constructor(this.r, this.g, this.b); }
  add(c) { this.r += c.r; this.g += c.g; this.b += c.b; return this; }
  addScalar(s) { this.r += s; this.g += s; this.b += s; return this; }
  multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
  multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  lerpColors(a, b, t) { return this.copy(a).lerp(b, t); }
  convertSRGBToLinear() {
    const f = c => c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
    return this.setRGB(f(this.r), f(this.g), f(this.b));
  }
  convertLinearToSRGB() {
    const f = c => c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055;
    return this.setRGB(f(this.r), f(this.g), f(this.b));
  }
  equals(c) { return c.r === this.r && c.g === this.g && c.b === this.b; }
  fromArray(a, o = 0) { this.r = a[o]; this.g = a[o + 1]; this.b = a[o + 2]; return this; }
  toArray(a = [], o = 0) { a[o] = this.r; a[o + 1] = this.g; a[o + 2] = this.b; return a; }
}

class Box3 {
  constructor(min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)) { this.min = min; this.max = max; }
  set(min, max) { this.min.copy(min); this.max.copy(max); return this; }
  copy(b) { return this.set(b.min, b.max); }
  clone() { return new Box3().copy(this); }
  makeEmpty() { this.min.setScalar(Infinity); this.max.setScalar(-Infinity); return this; }
  isEmpty() { return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z; }
  expandByPoint(p) { this.min.min(p); this.max.max(p); return this; }
  setFromPoints(points) { this.makeEmpty(); for (const p of points) this.expandByPoint(p); return this; }
  getCenter(out) { return this.isEmpty() ? out.set(0, 0, 0) : out.addVectors(this.min, this.max).multiplyScalar(0.5); }
  getSize(out) { return this.isEmpty() ? out.set(0, 0, 0) : out.subVectors(this.max, this.min); }
  clampPoint(p, out) { return out.copy(p).max(this.min).min(this.max); }
  distanceToPoint(p) { return this.clampPoint(p, new Vector3()).distanceTo(p); }
  intersectsSphere(s) { return this.clampPoint(s.center, new Vector3()).distanceToSquared(s.center) <= s.radius * s.radius; }
  containsPoint(p) { return !(p.x < this.min.x || p.x > this.max.x || p.y < this.min.y || p.y > this.max.y || p.z < this.min.z || p.z > this.max.z); }
  intersectsBox(b) { return !(b.max.x < this.min.x || b.min.x > this.max.x || b.max.y < this.min.y || b.min.y > this.max.y || b.max.z < this.min.z || b.min.z > this.max.z); }
  applyMatrix4(m) {
    if (this.isEmpty()) return this;
    const points = [];
    for (let i = 0; i < 8; i++) points.push(new Vector3(i & 1 ? this.max.x : this.min.x, i & 2 ? this.max.y : this.min.y, i & 4 ? this.max.z : this.min.z).applyMatrix4(m));
    return this.setFromPoints(points);
  }
}

class Sphere {
  constructor(center = new Vector3(), radius = -1) { this.center = center; this.radius = radius; }
  set(c, r) { this.center.copy(c); this.radius = r; return this; }
  copy(s) { return this.set(s.center, s.radius); }
  clone() { return new Sphere().copy(this); }
  applyMatrix4(m) { this.center.applyMatrix4(m); this.radius *= m.getMaxScaleOnAxis(); return this; }
  distanceToPoint(p) { return p.distanceTo(this.center) - this.radius; }
  containsPoint(p) { return p.distanceToSquared(this.center) <= this.radius * this.radius; }
  intersectsSphere(s) { const r = this.radius + s.radius; return s.center.distanceToSquared(this.center) <= r * r; }
  intersectsBox(b) { return b.intersectsSphere(this); }
}

class Plane {
  constructor(normal = new Vector3(1, 0, 0), constant = 0) { this.normal = normal; this.constant = constant; }
  set(n, c) { this.normal.copy(n); this.constant = c; return this; }
  setComponents(x, y, z, w) { this.normal.set(x, y, z); this.constant = w; return this; }
  copy(p) { return this.set(p.normal, p.constant); }
  clone() { return new Plane().copy(this); }
  normalize() { const k = 1 / this.normal.length(); this.normal.multiplyScalar(k); this.constant *= k; return this; }
  negate() { this.constant *= -1; this.normal.negate(); return this; }
  setFromNormalAndCoplanarPoint(n, p) { this.normal.copy(n); this.constant = -p.dot(this.normal); return this; }
  distanceToPoint(p) { return this.normal.dot(p) + this.constant; }
  applyMatrix4(m) {
    const normal = new Matrix3().getNormalMatrix(m);
    const point = this.normal.clone().multiplyScalar(-this.constant).applyMatrix4(m);
    const n = this.normal.applyMatrix3(normal).normalize();
    this.constant = -point.dot(n);
    return this;
  }
}

class Frustum {
  constructor() { this.planes = [new Plane(), new Plane(), new Plane(), new Plane(), new Plane(), new Plane()]; }
  setFromProjectionMatrix(m) {
    const p = this.planes, e = m.elements;
    const me0 = e[0], me1 = e[1], me2 = e[2], me3 = e[3], me4 = e[4], me5 = e[5], me6 = e[6], me7 = e[7], me8 = e[8], me9 = e[9], me10 = e[10], me11 = e[11], me12 = e[12], me13 = e[13], me14 = e[14], me15 = e[15];
    p[0].setComponents(me3 - me0, me7 - me4, me11 - me8, me15 - me12).normalize();
    p[1].setComponents(me3 + me0, me7 + me4, me11 + me8, me15 + me12).normalize();
    p[2].setComponents(me3 + me1, me7 + me5, me11 + me9, me15 + me13).normalize();
    p[3].setComponents(me3 - me1, me7 - me5, me11 - me9, me15 - me13).normalize();
    p[4].setComponents(me3 - me2, me7 - me6, me11 - me10, me15 - me14).normalize();
    p[5].setComponents(me3 + me2, me7 + me6, me11 + me10, me15 + me14).normalize();
    return this;
  }
  intersectsSphere(s) { for (const p of this.planes) if (p.distanceToPoint(s.center) < -s.radius) return false; return true; }
  intersectsBox(b) {
    for (const p of this.planes) {
      const n = p.normal;
      if (n.x * (n.x > 0 ? b.max.x : b.min.x) + n.y * (n.y > 0 ? b.max.y : b.min.y) + n.z * (n.z > 0 ? b.max.z : b.min.z) + p.constant < 0) return false;
    }
    return true;
  }
  containsPoint(v) { for (const p of this.planes) if (p.distanceToPoint(v) < 0) return false; return true; }
}

Vector2.prototype.isVector2 = true; Vector3.prototype.isVector3 = true; Vector4.prototype.isVector4 = true;
Matrix3.prototype.isMatrix3 = true; Matrix4.prototype.isMatrix4 = true; Color.prototype.isColor = true;
Object.assign(THREE, { Vector2, Vector3, Vector4, Quaternion, Euler, Matrix3, Matrix4, Color, Box3, Sphere, Plane, Frustum });
