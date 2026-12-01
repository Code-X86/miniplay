'use strict';
// Hashing, value noise and seeded RNG used by world gen and texture painting.
function hash2(x, z, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function hash3(x, y, z, s) { return hash2(x ^ Math.imul(y | 0, 1103515245), z ^ Math.imul(y | 0, 12345), s); }
const fade = t => t * t * (3 - 2 * t);
function noise2(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), u = fade(x - xi), v = fade(z - zi);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  const ab = a + (b - a) * u;
  return ab + ((c + (d - c) * u) - ab) * v;
}
function noise3(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  // straight-line hash3 samples: same values/order as the old nested-lerp version, without allocating two closures per call
  const a00 = hash3(xi, yi, zi, s), a10 = hash3(xi + 1, yi, zi, s), a01 = hash3(xi, yi + 1, zi, s), a11 = hash3(xi + 1, yi + 1, zi, s);
  const b00 = hash3(xi, yi, zi + 1, s), b10 = hash3(xi + 1, yi, zi + 1, s), b01 = hash3(xi, yi + 1, zi + 1, s), b11 = hash3(xi + 1, yi + 1, zi + 1, s);
  const p0 = a00 + (a10 - a00) * u, p1 = a01 + (a11 - a01) * u;
  const q0 = b00 + (b10 - b00) * u, q1 = b01 + (b11 - b01) * u;
  const A = p0 + (p1 - p0) * v, B = q0 + (q1 - q0) * v;
  return A + (B - A) * w;
}
function fbm2(x, z, oct, s) {
  let a = 1, f = 1, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { sum += a * noise2(x * f, z * f, s + i * 31); n += a; a *= 0.5; f *= 2; }
  return sum / n;
}
function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function sstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
