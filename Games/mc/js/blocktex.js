'use strict';
// ================= TEXTURES FOR THE EXTENDED BLOCK SET =================
// Painted into the shared atlas before data.js, which looks the tiles up by name.
(() => {
  const jitter = (c, a) => (x, y, r) => sc(c, 1 - a + r() * a * 2);
  const stone = (c, a = 0.1, blotch = 0.12) => (x, y, r) => sc(c, 1 - a + r() * a * 2 + (noise2(x / 3.2, y / 3.2, c[0] + c[1] * 3) - 0.5) * blotch * 2);
  const speckled = (c, dot, chance = 0.12) => (x, y, r) => r() < chance ? sc(dot, 0.9 + r() * 0.2) : sc(c, 0.9 + r() * 0.2);
  // running-bond bricks of w x h pixels
  const bricks = (c, mortar, w = 8, h = 4) => (x, y, r) => {
    const row = Math.floor(y / h), off = (row % 2) * (w >> 1);
    if (y % h === h - 1 || (x + off) % w === w - 1) return sc(mortar, 0.92 + r() * 0.16);
    return sc(c, 0.88 + r() * 0.18 + (y % h === 0 ? 0.08 : 0));
  };
  const tiles = (c, grout, size = 8) => (x, y, r) => (x % size === size - 1 || y % size === size - 1) ? sc(grout, 0.95 + r() * 0.1) : sc(c, 0.92 + r() * 0.12 + ((x % size === 0 || y % size === 0) ? 0.1 : 0));
  const polished = c => (x, y, r) => sc(c, (x === 0 || y === 0) ? 1.18 : (x === 15 || y === 15) ? 0.74 : 0.95 + r() * 0.1);
  const planks = c => (x, y, r) => {
    const board = y >> 2, seam = (board * 5 + 3) % 16;
    if (y % 4 === 3 || x === seam) return sc(c, 0.66 + r() * 0.08);
    return sc(c, 0.9 + r() * 0.12 + Math.sin((x + board * 7) * 0.8) * 0.05);
  };
  const bark = c => (x, y, r) => sc(c, 0.78 + ((x * 7 + (y >> 3)) % 5 === 0 ? -0.14 : 0) + r() * 0.34);
  const rings = (outer, inner) => (x, y, r) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d > 6.5) return sc(outer, 0.85 + r() * 0.25);
    return sc(inner, 0.9 + (Math.floor(d) % 2 ? -0.14 : 0.04) + r() * 0.1);
  };
  const leaves = (c, bloom) => (x, y, r) => r() < 0.2 ? CLEAR : bloom && r() < 0.09 ? sc(bloom, 0.9 + r() * 0.2) : sc(c, 0.62 + r() * 0.4 + noise2(x / 3, y / 3, 57) * 0.08);
  // tinted glass: a solid frame with a fine screen of colour, so the world shows through
  const glass = c => (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return sc(c, 1.12);
    if ((x === y && x > 2 && x < 7) || (x - y === 5 && x > 8 && x < 12)) return cmix(c, [255, 255, 255], 0.65);
    return (x + y * 3) % 4 === 0 ? sc(c, 0.92 + r() * 0.16) : CLEAR;
  };
  const lamp = c => (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15 || x === 7 || y === 7) return sc(c, 0.55);
    const d = Math.hypot((x % 8) - 3, (y % 8) - 3);
    return cmix(sc(c, 0.95 + r() * 0.1), [255, 255, 250], Math.max(0, 0.72 - d * 0.2));
  };
  const glazed = (c, k) => (x, y, r) => {
    const a = Math.abs(x - 7.5), b = Math.abs(y - 7.5), v = Math.floor(k % 2 ? a + b : Math.max(a, b) + Math.min(a, b) * 0.5);
    return v % 4 === 0 ? cmix(c, [250, 248, 240], 0.7) : v % 4 === 2 ? sc(c, 0.6) : sc(c, 0.95 + r() * 0.1);
  };
  const metal = c => (x, y, r) => sc(c, (x === 0 || y === 0) ? 1.25 : (x === 15 || y === 15) ? 0.7 : (y % 5 === 4 ? 0.86 : 0.97 + r() * 0.06 + (x + y < 10 ? 0.07 : 0)));
  const marble = (base, vein) => (x, y, r) => {
    const v = Math.abs(noise2(x / 5, y / 5, base[0] + 11) - 0.5);
    return v < 0.045 ? sc(vein, 0.95 + r() * 0.1) : sc(base, 0.95 + r() * 0.08 + v * 0.1);
  };
  const shingles = c => (x, y, r) => {
    const row = y >> 2, u = (x + (row % 2) * 4) % 8;
    if (y % 4 === 3 && (u < 2 || u > 5)) return sc(c, 0.5);
    return sc(c, 1.15 - (y % 4) * 0.14 - (u === 0 ? 0.25 : 0) + r() * 0.08);
  };
  const checker = (a, b) => (x, y, r) => sc(((x >> 3) + (y >> 3)) % 2 ? b : a, 0.95 + r() * 0.08);
  const T = (name, fn) => { if (!(name in TILE)) tile(name, fn); };

  // colours
  DYES.forEach(([c, rgb], i) => {
    T('glass_' + c, glass(rgb));
    T('lamp_' + c, lamp(rgb));
    T('bricks_' + c, bricks(rgb, cmix(rgb, [200, 196, 190], 0.6)));
    T('terracotta_' + c, jitter(cmix(rgb, [150, 92, 66], 0.46), 0.05));
    T('glazed_' + c, glazed(rgb, i));
  });

  // woods
  for (const [k, plank, side, ring] of [
    ['jungle', [168, 120, 82], [88, 68, 30], [172, 132, 88]], ['acacia', [180, 98, 52], [108, 100, 92], [182, 104, 60]], ['mangrove', [122, 52, 46], [82, 66, 40], [124, 56, 50]],
    ['bamboo', [208, 186, 92], [122, 146, 52], [196, 178, 96]], ['crimson', [112, 50, 78], null, null], ['warped', [44, 112, 108], null, null]]) {
    T(k + '_planks', planks(plank));
    if (side) { T(k + '_log', bark(side)); T(k + '_top', rings(side, ring)); T('stripped_' + k, planks(ring)); }
  }
  T('stripped_dark_oak', planks([92, 68, 40]));
  T('jungle_leaves', leaves([42, 128, 24])); T('acacia_leaves', leaves([98, 132, 40])); T('mangrove_leaves', leaves([78, 120, 34]));
  T('azalea_leaves', leaves([86, 122, 44])); T('flowering_azalea_leaves', leaves([86, 122, 44], [222, 112, 196])); T('autumn_leaves', leaves([196, 96, 28], [226, 164, 40]));

  // stone and earth
  const S1 = {
    deepslate: stone([78, 78, 84]), cobbled_deepslate: bricks([84, 84, 90], [46, 46, 52], 6, 5), polished_deepslate: polished([76, 76, 82]),
    deepslate_bricks: bricks([74, 74, 80], [36, 36, 42], 8, 8), deepslate_tiles: tiles([62, 62, 68], [32, 32, 36], 4), chiseled_deepslate: rings([58, 58, 64], [86, 86, 94]),
    tuff: speckled([110, 112, 104], [82, 84, 78]), polished_tuff: polished([112, 116, 106]), tuff_bricks: bricks([114, 118, 108], [76, 78, 72], 8, 8),
    mud: stone([62, 58, 64], 0.07), packed_mud: stone([146, 108, 82], 0.06), mud_bricks: bricks([140, 106, 84], [98, 72, 56]),
    smooth_basalt: stone([72, 72, 78], 0.06, 0.06), polished_basalt: tiles([92, 92, 98], [60, 60, 66], 16),
    blackstone_bricks: bricks([48, 42, 52], [22, 18, 26], 8, 8), gilded_blackstone: speckled([44, 38, 46], [232, 178, 40], 0.09),
    smooth_quartz: stone([236, 232, 224], 0.025, 0.02), quartz_bricks: bricks([232, 228, 220], [186, 180, 172], 8, 8),
    red_nether_bricks: bricks([84, 8, 10], [40, 2, 4]), cracked_nether_bricks: (x, y, r) => (x === y || x === 15 - (y >> 1)) ? [20, 8, 10] : bricks([46, 22, 26], [22, 10, 12])(x, y, r),
    cut_sandstone: tiles([218, 205, 158], [180, 166, 122], 16), cut_red_sandstone: tiles([186, 100, 36], [146, 76, 24], 16),
    marble: marble([232, 232, 236], [150, 154, 168]), black_marble: marble([34, 32, 40], [190, 176, 132]), green_marble: marble([48, 96, 76], [182, 214, 196]),
    marble_bricks: bricks([230, 230, 234], [172, 174, 184], 8, 8), limestone: speckled([212, 204, 180], [188, 178, 150]), limestone_bricks: bricks([214, 206, 182], [164, 154, 128]),
    slate: tiles([70, 82, 96], [44, 52, 62], 8), paving: bricks([128, 128, 132], [84, 84, 88], 8, 8),
    amethyst_bricks: bricks([146, 104, 196], [92, 60, 132], 8, 8), obsidian_bricks: bricks([30, 20, 46], [62, 40, 96], 8, 8),
    ice_bricks: bricks([150, 190, 244], [214, 232, 255], 8, 8), snow_bricks: bricks([240, 246, 250], [190, 204, 216], 8, 8),
    red_shingles: shingles([168, 58, 46]), blue_shingles: shingles([54, 84, 158]), green_shingles: shingles([54, 118, 70]), black_shingles: shingles([50, 48, 56]), brown_shingles: shingles([122, 80, 46]),
    checker_tiles: checker([232, 232, 232], [34, 34, 38]), red_checker_tiles: checker([232, 232, 232], [170, 40, 40]), blue_checker_tiles: checker([232, 232, 232], [44, 78, 168]), green_checker_tiles: checker([214, 222, 196], [62, 110, 70]),
    lapis_block: speckled([34, 74, 168], [74, 128, 224], 0.18), redstone_block: speckled([168, 16, 8], [240, 60, 36], 0.15), netherite_block: metal([68, 60, 66]),
    raw_iron_block: speckled([170, 140, 116], [220, 190, 160], 0.2), raw_gold_block: speckled([218, 168, 46], [252, 222, 96], 0.2), raw_copper_block: speckled([156, 92, 70], [88, 160, 130], 0.12),
    cut_copper: tiles([192, 108, 82], [138, 72, 54], 8), cut_exposed_copper: tiles([162, 126, 104], [116, 90, 74], 8), cut_weathered_copper: tiles([108, 154, 112], [76, 112, 80], 8), cut_oxidized_copper: tiles([82, 164, 134], [56, 118, 96], 8),
    steel_block: metal([156, 164, 176]), bronze_block: metal([176, 116, 58]), silver_block: metal([214, 220, 228]), ruby_block: metal([204, 28, 62]), sapphire_block: metal([36, 82, 214]), topaz_block: metal([232, 156, 26]),
    sponge: speckled([198, 190, 62], [124, 112, 28], 0.2), wet_sponge: speckled([128, 138, 56], [66, 78, 30], 0.2),
    honeycomb_block: (x, y) => { const row = Math.floor(y / 5), u = (x + (row % 2) * 3) % 6; return (y % 5 === 4 || u === 5) ? [150, 90, 14] : [232, 160 + ((u + y) % 3) * 8, 36]; },
    honey_block: stone([236, 164, 30], 0.04, 0.12), slime_block: (x, y, r) => (x > 3 && x < 12 && y > 3 && y < 12) ? sc([92, 164, 72], 0.9 + r() * 0.1) : sc([130, 206, 108], 0.95 + r() * 0.1),
    dried_kelp_block: bricks([54, 66, 40], [28, 36, 20], 16, 4), bone_block_side: (x, y, r) => sc([226, 222, 198], x % 5 === 0 ? 0.82 : 0.95 + r() * 0.08), bone_block_top: rings([196, 190, 162], [232, 228, 204]),
    target_block: (x, y, r) => { const d = Math.floor(Math.hypot(x - 7.5, y - 7.5)); return d < 2 || (d > 3 && d < 6) ? sc([188, 44, 38], 0.95 + r() * 0.08) : sc([232, 224, 204], 0.95 + r() * 0.08); },
    barrel_side: (x, y, r) => (y === 2 || y === 13) ? [70, 66, 62] : sc([138, 100, 56], (x % 4 === 3 ? 0.66 : 0.92) + r() * 0.12), barrel_top: rings([92, 66, 36], [154, 116, 68]),
    crate: (x, y, r) => (x < 2 || y < 2 || x > 13 || y > 13 || x === y || x === 15 - y) ? sc([108, 78, 40], 0.9 + r() * 0.15) : sc([176, 136, 80], 0.9 + r() * 0.12),
    thatch: (x, y, r) => sc([190, 160, 74], 0.65 + noise2(x * 1.7, y / 4, 91) * 0.6 + r() * 0.1 - (y % 8 === 7 ? 0.2 : 0)),
    note_block: (x, y, r) => (x > 5 && x < 11 && y > 3 && y < 12 && (x === 9 || y > 8)) ? [30, 20, 14] : sc([116, 76, 52], (x < 1 || y < 1 || x > 14 || y > 14 ? 0.65 : 0.95) + r() * 0.1),
    paper_lantern: lamp([240, 108, 60]), crystal_lamp: lamp([150, 220, 255]), moon_lamp: (x, y, r) => cmix([226, 228, 214], [160, 164, 150], noise2(x / 3, y / 3, 17) > 0.58 ? 0.8 : r() * 0.15),
    circuit_block: (x, y, r) => (x % 5 === 2 && y > 2 && y < 13) || (y % 5 === 2 && x > 2 && x < 13) ? [90, 232, 180] : sc([24, 46, 44], 0.9 + r() * 0.2),
    rainbow_block: (x, y, r) => sc([[224, 52, 52], [240, 140, 30], [240, 216, 48], [70, 184, 70], [50, 130, 226], [118, 72, 200]][Math.floor(((x + y) % 16) * 6 / 16)], 0.94 + r() * 0.1),
    galaxy_block: (x, y, r) => r() < 0.07 ? [250, 246, 255] : cmix([22, 12, 52], [96, 44, 140], Math.max(0, noise2(x / 4, y / 4, 7) - 0.3) * 1.6),
  };
  for (const name in S1) T(name, S1[name]);
})();
