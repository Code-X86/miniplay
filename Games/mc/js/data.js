'use strict';
// ================= BLOCKS =================
// t: [top, side, bottom]; h: hardness (seconds-ish, -1 unbreakable); tool: preferred tool; tier: pickaxe tier required to get drops
const B = [null], BL = {};
const ITEM_ID0 = 256, BLOCK_ID2 = 1024;   // ids: 1..255 legacy blocks, 256..1023 items, 1024..4095 new blocks (see round 8)
const isBlockId = id => id < ITEM_ID0 || (id >= BLOCK_ID2 && id < 4096);
function blk(key, n, t, o = {}) {
  const d = Object.assign({ key, n, shape: 'cube', h: 1, tool: null, tier: 0, light: 0 }, o);
  d.t = t.map(x => typeof x === 'number' ? x : TILE[x]);
  if (o.front) d.front = TILE[o.front];
  d.id = B.length; B.push(d); BL[key] = d.id;
}
blk('grass', 'Grass Block', ['grass_top', 'grass_side', 'dirt'], { h: 0.6, tool: 'shovel', drop: 'dirt' });
blk('dirt', 'Dirt', ['dirt', 'dirt', 'dirt'], { h: 0.5, tool: 'shovel' });
blk('stone', 'Stone', ['stone', 'stone', 'stone'], { h: 1.5, tool: 'pickaxe', tier: 1, drop: 'cobble' });
blk('sand', 'Sand', ['sand', 'sand', 'sand'], { h: 0.5, tool: 'shovel', gravity: 1 });
blk('water', 'Water', ['water', 'water', 'water'], { h: -1, liquid: 1, transp: 1 });
blk('log', 'Oak Log', ['log_top', 'log_side', 'log_top'], { h: 2, tool: 'axe', fuel: 15 });
blk('leaves', 'Oak Leaves', ['leaves', 'leaves', 'leaves'], { h: 0.2, transp: 1, leaves: 1, drop: () => Math.random() < 0.06 ? ['apple', 1] : null });
blk('planks', 'Oak Planks', ['planks', 'planks', 'planks'], { h: 2, tool: 'axe', fuel: 15 });
blk('cobble', 'Cobblestone', ['cobble', 'cobble', 'cobble'], { h: 2, tool: 'pickaxe', tier: 1 });
blk('glass', 'Glass', ['glass', 'glass', 'glass'], { h: 0.3, transp: 1, drop: null });
blk('bedrock', 'Bedrock', ['bedrock', 'bedrock', 'bedrock'], { h: -1 });
blk('bricks', 'Bricks', ['bricks', 'bricks', 'bricks'], { h: 2, tool: 'pickaxe', tier: 1 });
blk('coal_ore', 'Coal Ore', ['coal_ore', 'coal_ore', 'coal_ore'], { h: 3, tool: 'pickaxe', tier: 1, drop: 'coal' });
blk('iron_ore', 'Iron Ore', ['iron_ore', 'iron_ore', 'iron_ore'], { h: 3, tool: 'pickaxe', tier: 2 });
blk('snow', 'Snow Block', ['snow', 'snow_side', 'dirt'], { h: 0.3, tool: 'shovel' });
blk('gold_ore', 'Gold Ore', ['gold_ore', 'gold_ore', 'gold_ore'], { h: 3, tool: 'pickaxe', tier: 3 });
blk('diamond_ore', 'Diamond Ore', ['diamond_ore', 'diamond_ore', 'diamond_ore'], { h: 3, tool: 'pickaxe', tier: 3, drop: 'diamond' });
blk('table', 'Crafting Table', ['table_top', 'table_side', 'planks'], { h: 2.5, tool: 'axe', use: 'table', fuel: 15 });
blk('tnt', 'TNT', ['tnt_top', 'tnt_side', 'tnt_top'], { h: 0 });
blk('wool', 'White Wool', ['wool', 'wool', 'wool'], { h: 0.8 });
blk('stone_bricks', 'Stone Bricks', ['stone_bricks', 'stone_bricks', 'stone_bricks'], { h: 1.5, tool: 'pickaxe', tier: 1 });
blk('obsidian', 'Obsidian', ['obsidian', 'obsidian', 'obsidian'], { h: 50, tool: 'pickaxe', tier: 4 });
blk('glowstone', 'Glowstone', ['glowstone', 'glowstone', 'glowstone'], { h: 0.3, light: 15 });
blk('gravel', 'Gravel', ['gravel', 'gravel', 'gravel'], { h: 0.6, tool: 'shovel', gravity: 1, drop: () => [Math.random() < 0.1 && ITN.flint ? 'flint' : 'gravel', 1] });
blk('lava', 'Lava', ['lava', 'lava', 'lava'], { h: -1, liquid: 2, light: 12 });
blk('sandstone', 'Sandstone', ['sandstone_top', 'sandstone_side', 'sandstone_top'], { h: 0.8, tool: 'pickaxe', tier: 1 });
blk('cactus', 'Cactus', ['cactus_top', 'cactus_side', 'cactus_top'], { h: 0.4, transp: 1 });
blk('ice', 'Ice', ['ice', 'ice', 'ice'], { h: 0.5, tool: 'pickaxe', transp: 1, drop: null });
blk('spruce_log', 'Spruce Log', ['spruce_top', 'spruce_log', 'spruce_top'], { h: 2, tool: 'axe', fuel: 15 });
blk('spruce_leaves', 'Spruce Leaves', ['spruce_leaves', 'spruce_leaves', 'spruce_leaves'], { h: 0.2, transp: 1, leaves: 1, drop: null });
blk('tall_grass', 'Tall Grass', ['tall_grass', 'tall_grass', 'tall_grass'], { h: 0, shape: 'cross', transp: 1, drop: () => Math.random() < 0.3 ? ['seeds', 1] : null, replace: 1 });
blk('flower_red', 'Poppy', ['flower_red', 'flower_red', 'flower_red'], { h: 0, shape: 'cross', transp: 1 });
blk('flower_yellow', 'Dandelion', ['flower_yellow', 'flower_yellow', 'flower_yellow'], { h: 0, shape: 'cross', transp: 1 });
blk('torch', 'Torch', ['torch', 'torch', 'torch'], { h: 0, shape: 'torch', transp: 1, light: 14 });
blk('furnace', 'Furnace', ['furnace_top', 'furnace_side', 'furnace_top'], { h: 3.5, tool: 'pickaxe', tier: 1, front: 'furnace_front', use: 'furnace' });
blk('chest', 'Chest', ['chest_top', 'chest_side', 'chest_top'], { h: 2.5, tool: 'axe', front: 'chest_front', frontDir: 3, chestDir: 3, use: 'chest', fuel: 15 });
blk('furnace_lit', 'Lit Furnace', ['furnace_top', 'furnace_side', 'furnace_top'], { h: 3.5, tool: 'pickaxe', tier: 1, front: 'furnace_front_lit', use: 'furnace', light: 13, drop: 'furnace', hidden: 1 });
blk('pumpkin', 'Pumpkin', ['pumpkin_top', 'pumpkin_side', 'pumpkin_top'], { h: 1, tool: 'axe' });
blk('birch_log', 'Birch Log', ['birch_top', 'birch_log', 'birch_top'], { h: 2, tool: 'axe', fuel: 15 });
blk('birch_leaves', 'Birch Leaves', ['birch_leaves', 'birch_leaves', 'birch_leaves'], { h: 0.2, transp: 1, leaves: 1, drop: () => Math.random() < 0.03 ? ['apple', 1] : null });
blk('cherry_log', 'Cherry Log', ['cherry_top', 'cherry_log', 'cherry_top'], { h: 2, tool: 'axe', fuel: 15 });
blk('cherry_leaves', 'Cherry Blossom Leaves', ['cherry_leaves', 'cherry_leaves', 'cherry_leaves'], { h: 0.2, transp: 1, leaves: 1, drop: null });
blk('blue_orchid', 'Blue Orchid', ['blue_orchid', 'blue_orchid', 'blue_orchid'], { h: 0, shape: 'cross', transp: 1 });
blk('allium', 'Allium', ['allium', 'allium', 'allium'], { h: 0, shape: 'cross', transp: 1 });
blk('tulip_pink', 'Pink Tulip', ['tulip_pink', 'tulip_pink', 'tulip_pink'], { h: 0, shape: 'cross', transp: 1 });
blk('tulip_orange', 'Orange Tulip', ['tulip_orange', 'tulip_orange', 'tulip_orange'], { h: 0, shape: 'cross', transp: 1 });
blk('cornflower', 'Cornflower', ['cornflower', 'cornflower', 'cornflower'], { h: 0, shape: 'cross', transp: 1 });
blk('fern', 'Fern', ['fern', 'fern', 'fern'], { h: 0, shape: 'cross', transp: 1, drop: () => Math.random() < 0.2 ? ['seeds', 1] : null, replace: 1 });
blk('sugar_cane', 'Sugar Cane', ['sugar_cane', 'sugar_cane', 'sugar_cane'], { h: 0, shape: 'cross', transp: 1 });
blk('moss_block', 'Moss Block', ['moss_block', 'moss_block', 'moss_block'], { h: 0.3, tool: 'shovel' });
blk('mossy_cobble', 'Mossy Cobblestone', ['mossy_cobble', 'mossy_cobble', 'mossy_cobble'], { h: 2, tool: 'pickaxe', tier: 1 });
blk('clay', 'Clay', ['clay', 'clay', 'clay'], { h: 0.6, tool: 'shovel' });
// ---- round 4: underground & ocean biomes (keep B.length <= 256: path tracer block lookup texture is 256 wide, voxel ids are Uint8) ----
blk('glow_berries', 'Glow Berries', ['glow_berries', 'glow_berries', 'glow_berries'], { h: 0, shape: 'cross', transp: 1, light: 10 });
blk('amethyst_block', 'Amethyst Block', ['amethyst_block', 'amethyst_block', 'amethyst_block'], { h: 1.5, tool: 'pickaxe', tier: 1 });
blk('amethyst_cluster', 'Amethyst Cluster', ['amethyst_cluster', 'amethyst_cluster', 'amethyst_cluster'], { h: 1.5, shape: 'cross', transp: 1, light: 5, tool: 'pickaxe' });
blk('calcite', 'Calcite', ['calcite', 'calcite', 'calcite'], { h: 0.8, tool: 'pickaxe', tier: 1 });
blk('pointed_dripstone', 'Pointed Dripstone', ['pointed_dripstone', 'pointed_dripstone', 'pointed_dripstone'], { h: 1.5, shape: 'cross', transp: 1, tool: 'pickaxe' });
blk('dripstone_block', 'Dripstone Block', ['dripstone_block', 'dripstone_block', 'dripstone_block'], { h: 1.5, tool: 'pickaxe', tier: 1 });
blk('coral_red', 'Fire Coral Block', ['coral_red', 'coral_red', 'coral_red'], { h: 1.5, tool: 'pickaxe', tier: 1 });
blk('coral_blue', 'Tube Coral Block', ['coral_blue', 'coral_blue', 'coral_blue'], { h: 1.5, tool: 'pickaxe', tier: 1 });
blk('packed_ice', 'Packed Ice', ['packed_ice', 'packed_ice', 'packed_ice'], { h: 0.5, tool: 'pickaxe', drop: null });
blk('glow_mushroom', 'Glow Mushroom', ['glow_mushroom', 'glow_mushroom', 'glow_mushroom'], { h: 0, shape: 'cross', transp: 1, light: 7 });
// ---- round 5: decorative building blocks (append only: ids are saved) ----
const cube = (k, n, tl, o) => blk(k, n, [tl, tl, tl], o);
const PICK1 = { h: 1.5, tool: 'pickaxe', tier: 1 };
const DYE_NAMES = { white: 'White', orange: 'Orange', magenta: 'Magenta', light_blue: 'Light Blue', yellow: 'Yellow', lime: 'Lime', pink: 'Pink', gray: 'Gray',
  light_gray: 'Light Gray', cyan: 'Cyan', purple: 'Purple', blue: 'Blue', brown: 'Brown', green: 'Green', red: 'Red', black: 'Black' };
for (const c in DYE_NAMES) if (c !== 'white') cube('wool_' + c, DYE_NAMES[c] + ' Wool', 'wool_' + c, { h: 0.8 });
for (const c in DYE_NAMES) cube('concrete_' + c, DYE_NAMES[c] + ' Concrete', 'concrete_' + c, { h: 1.8, tool: 'pickaxe', tier: 1 });
cube('terracotta', 'Terracotta', 'terracotta', { h: 1.25, tool: 'pickaxe', tier: 1 });
const TERRA_COLS = ['white', 'orange', 'yellow', 'red', 'light_blue', 'green', 'black', 'cyan', 'purple', 'brown'];
for (const c of TERRA_COLS) cube('terracotta_' + c, DYE_NAMES[c] + ' Terracotta', 'terracotta_' + c, { h: 1.25, tool: 'pickaxe', tier: 1 });
const GLAZED = { blue: 'light_blue', orange: 'orange', yellow: 'yellow', lime: 'green', purple: 'purple', red: 'red', cyan: 'cyan', white: 'white' };  // glazed colour -> terracotta it is fired from
for (const c in GLAZED) cube('glazed_' + c, DYE_NAMES[c] + ' Glazed Terracotta', 'glazed_' + c, { h: 1.4, tool: 'pickaxe', tier: 1 });
blk('bookshelf', 'Bookshelf', ['planks', 'bookshelf', 'planks'], { h: 1.5, tool: 'axe', fuel: 15 });
cube('sea_lantern', 'Sea Lantern', 'sea_lantern', { h: 0.3, light: 15 });
cube('shroomlight', 'Shroomlight', 'shroomlight', { h: 0.3, light: 15, tool: 'axe' });
cube('redstone_lamp', 'Lamp', 'redstone_lamp', { h: 0.3, light: 15 });
cube('quartz_block', 'Block of Quartz', 'quartz_block', { h: 0.8, tool: 'pickaxe', tier: 1 });
blk('quartz_pillar', 'Quartz Pillar', ['quartz_pillar_top', 'quartz_pillar', 'quartz_pillar_top'], { h: 0.8, tool: 'pickaxe', tier: 1 });
cube('chiseled_quartz', 'Chiseled Quartz Block', 'chiseled_quartz', { h: 0.8, tool: 'pickaxe', tier: 1 });
for (const s of ['andesite', 'diorite', 'granite']) {
  const N = s[0].toUpperCase() + s.slice(1);
  cube(s, N, s, PICK1); cube('polished_' + s, 'Polished ' + N, 'polished_' + s, PICK1);
}
cube('copper_block', 'Block of Copper', 'copper_block', { h: 3, tool: 'pickaxe', tier: 2 });
cube('exposed_copper', 'Exposed Copper', 'exposed_copper', { h: 3, tool: 'pickaxe', tier: 2 });
cube('weathered_copper', 'Weathered Copper', 'weathered_copper', { h: 3, tool: 'pickaxe', tier: 2 });
cube('oxidized_copper', 'Oxidized Copper', 'oxidized_copper', { h: 3, tool: 'pickaxe', tier: 2 });
cube('iron_block', 'Block of Iron', 'iron_block', { h: 5, tool: 'pickaxe', tier: 2 });
cube('gold_block', 'Block of Gold', 'gold_block', { h: 3, tool: 'pickaxe', tier: 3 });
cube('diamond_block', 'Block of Diamond', 'diamond_block', { h: 5, tool: 'pickaxe', tier: 3 });
cube('emerald_block', 'Block of Emerald', 'emerald_block', { h: 5, tool: 'pickaxe', tier: 3 });
cube('emerald_ore', 'Emerald Ore', 'emerald_ore', { h: 3, tool: 'pickaxe', tier: 3 });
cube('coal_block', 'Block of Coal', 'coal_block', { h: 5, tool: 'pickaxe', tier: 1, fuel: 800 });
blk('hay_block', 'Hay Bale', ['hay_top', 'hay_side', 'hay_top'], { h: 0.5, fuel: 20 });
blk('melon', 'Melon', ['melon_top', 'melon_side', 'melon_top'], { h: 1, tool: 'axe' });
blk('jack_o_lantern', "Jack o'Lantern", ['pumpkin_top', 'pumpkin_side', 'pumpkin_top'], { h: 1, tool: 'axe', front: 'jack_o_lantern', light: 15 });
cube('smooth_stone', 'Smooth Stone', 'smooth_stone', { h: 2, tool: 'pickaxe', tier: 1 });
cube('chiseled_stone_bricks', 'Chiseled Stone Bricks', 'chiseled_stone_bricks', PICK1);
cube('mossy_stone_bricks', 'Mossy Stone Bricks', 'mossy_stone_bricks', PICK1);
cube('cracked_stone_bricks', 'Cracked Stone Bricks', 'cracked_stone_bricks', PICK1);
blk('smooth_sandstone', 'Smooth Sandstone', ['smooth_sandstone', 'smooth_sandstone', 'smooth_sandstone'], { h: 2, tool: 'pickaxe', tier: 1 });
blk('chiseled_sandstone', 'Chiseled Sandstone', ['sandstone_top', 'chiseled_sandstone', 'sandstone_top'], { h: 0.8, tool: 'pickaxe', tier: 1 });
cube('red_sand', 'Red Sand', 'red_sand', { h: 0.5, tool: 'shovel', gravity: 1 });
blk('red_sandstone', 'Red Sandstone', ['red_sandstone_top', 'red_sandstone_side', 'red_sandstone_top'], { h: 0.8, tool: 'pickaxe', tier: 1 });
cube('netherrack', 'Netherrack', 'netherrack', { h: 0.4, tool: 'pickaxe', tier: 1 });
cube('nether_bricks', 'Nether Bricks', 'nether_bricks', { h: 2, tool: 'pickaxe', tier: 1 });
blk('basalt', 'Basalt', ['basalt_top', 'basalt_side', 'basalt_top'], { h: 1.25, tool: 'pickaxe', tier: 1 });
cube('blackstone', 'Blackstone', 'blackstone', PICK1);
cube('polished_blackstone', 'Polished Blackstone', 'polished_blackstone', { h: 2, tool: 'pickaxe', tier: 1 });
cube('prismarine', 'Prismarine', 'prismarine', PICK1);
cube('prismarine_bricks', 'Prismarine Bricks', 'prismarine_bricks', PICK1);
cube('dark_prismarine', 'Dark Prismarine', 'dark_prismarine', PICK1);
cube('end_stone', 'End Stone', 'end_stone', { h: 3, tool: 'pickaxe', tier: 1 });
cube('end_stone_bricks', 'End Stone Bricks', 'end_stone_bricks', { h: 3, tool: 'pickaxe', tier: 1 });
cube('purpur_block', 'Purpur Block', 'purpur', PICK1);
blk('purpur_pillar', 'Purpur Pillar', ['purpur', 'purpur_pillar', 'purpur'], PICK1);
const WOOD = { h: 2, tool: 'axe', fuel: 15 };
cube('spruce_planks', 'Spruce Planks', 'spruce_planks', WOOD);
cube('birch_planks', 'Birch Planks', 'birch_planks', WOOD);
cube('cherry_planks', 'Cherry Planks', 'cherry_planks', WOOD);
cube('dark_oak_planks', 'Dark Oak Planks', 'dark_oak_planks', WOOD);
blk('dark_oak_log', 'Dark Oak Log', ['dark_oak_top', 'dark_oak_log', 'dark_oak_top'], WOOD);
blk('stripped_oak_log', 'Stripped Oak Log', ['log_top', 'stripped_oak', 'log_top'], WOOD);
blk('stripped_spruce_log', 'Stripped Spruce Log', ['spruce_top', 'stripped_spruce', 'spruce_top'], WOOD);
blk('stripped_birch_log', 'Stripped Birch Log', ['birch_top', 'stripped_birch', 'birch_top'], WOOD);
blk('stripped_cherry_log', 'Stripped Cherry Log', ['cherry_top', 'stripped_cherry', 'cherry_top'], WOOD);
cube('blue_ice', 'Blue Ice', 'blue_ice', { h: 2.8, tool: 'pickaxe', drop: null });
// ---- round 6: non-cube shapes (append only). No per-block metadata exists, so every orientation/state is its own id;
// variants are hidden from the creative grid, drop their base item (d.item) and the item places the right variant.
// Shapes are lists of boxes in block-local 0..1 coords: [x0, y0, z0, x1, y1, z1] (+ optional 7th: texture v offset).
// Horizontal directions everywhere: 0 = -x (west), 1 = +x (east), 2 = -z (north), 3 = +z (south).
const HDIR = [[-1, 0], [1, 0], [0, -1], [0, 1]], HOPP = [1, 0, 3, 2];
const bx16 = (x0, y0, z0, x1, y1, z1, vo) => { const b = [x0 / 16, y0 / 16, z0 / 16, x1 / 16, y1 / 16, z1 / 16]; if (vo) b.push(vo / 16); return b; };
// a thin panel of thickness th (1/16 units) hugging the edge of the cell in direction f
const edgePanel = (f, th, y0 = 0, y1 = 16) => f === 0 ? bx16(0, y0, 0, th, y1, 16) : f === 1 ? bx16(16 - th, y0, 0, 16, y1, 16) : f === 2 ? bx16(0, y0, 0, 16, y1, th) : bx16(0, y0, 16 - th, 16, y1, 16);
const halfBox = (f, y0, y1) => f === 0 ? bx16(0, y0, 0, 8, y1, 16) : f === 1 ? bx16(8, y0, 0, 16, y1, 16) : f === 2 ? bx16(0, y0, 0, 16, y1, 8) : bx16(0, y0, 8, 16, y1, 16);
const shp = (base, o) => Object.assign({ h: B[BL[base]].h, tool: B[BL[base]].tool, tier: B[BL[base]].tier }, B[BL[base]].fuel ? { fuel: B[BL[base]].fuel } : {}, o);
const SLAB_MATS = [['oak', 'Oak', 'planks'], ['cobble', 'Cobblestone', 'cobble'], ['stone', 'Stone', 'stone'], ['stone_brick', 'Stone Brick', 'stone_bricks'],
  ['sandstone', 'Sandstone', 'sandstone'], ['brick', 'Brick', 'bricks']];
for (const [k, N, base] of SLAB_MATS) {
  const bt = B[BL[base]].t;
  blk(k + '_slab', N + ' Slab', bt, shp(base, { shape: 'box', boxes: [bx16(0, 0, 0, 16, 8, 16)], slab: 0, full: BL[base], roof: 1, drop: k + '_slab' }));
  blk(k + '_slab_top', N + ' Slab', bt, shp(base, { shape: 'box', boxes: [bx16(0, 8, 0, 16, 16, 16)], slab: 1, full: BL[base], roof: 1, hidden: 1, drop: k + '_slab' }));
}
const STAIR_MATS = [['oak', 'Oak', 'planks'], ['cobble', 'Cobblestone', 'cobble'], ['stone_brick', 'Stone Brick', 'stone_bricks'], ['brick', 'Brick', 'bricks']];
for (const [k, N, base] of STAIR_MATS) {
  const bt = B[BL[base]].t;
  for (let up = 0; up < 2; up++) for (let f = 0; f < 4; f++) {
    const key = k + '_stairs' + (f || up ? '_' + f + (up ? 'u' : '') : '');
    const boxes = up ? [bx16(0, 8, 0, 16, 16, 16), halfBox(f, 0, 8)] : [bx16(0, 0, 0, 16, 8, 16), halfBox(f, 8, 16)];
    blk(key, N + ' Stairs', bt, shp(base, { shape: 'box', boxes, stairs: { f, up, fam: k + '_stairs' }, roof: 1, hidden: f || up ? 1 : 0, drop: k + '_stairs' }));
  }
}
// connecting shapes: post + per-direction arms; conn = connection group (1 fence, 2 wall, 3 pane)
blk('oak_fence', 'Oak Fence', ['planks', 'planks', 'planks'], { h: 2, tool: 'axe', fuel: 15, shape: 'box', conn: 1,
  post: [bx16(6, 0, 6, 10, 16, 10)], arms: [0, 1, 2, 3].map(f => [0, 1].map(k => {
    const y0 = k ? 12 : 6, y1 = y0 + 3; return f === 0 ? bx16(0, y0, 7, 6, y1, 9) : f === 1 ? bx16(10, y0, 7, 16, y1, 9) : f === 2 ? bx16(7, y0, 0, 9, y1, 6) : bx16(7, y0, 10, 9, y1, 16); })),
  cpost: [bx16(6, 0, 6, 10, 24, 10)], carms: [[bx16(0, 0, 6, 6, 24, 10)], [bx16(10, 0, 6, 16, 24, 10)], [bx16(6, 0, 0, 10, 24, 6)], [bx16(6, 0, 10, 10, 24, 16)]] });
blk('cobble_wall', 'Cobblestone Wall', ['cobble', 'cobble', 'cobble'], { h: 2, tool: 'pickaxe', tier: 1, shape: 'box', conn: 2,
  post: [bx16(4, 0, 4, 12, 16, 12)], arms: [[bx16(0, 0, 5, 4, 14, 11)], [bx16(12, 0, 5, 16, 14, 11)], [bx16(5, 0, 0, 11, 14, 4)], [bx16(5, 0, 12, 11, 14, 16)]],
  cpost: [bx16(4, 0, 4, 12, 24, 12)], carms: [[bx16(0, 0, 5, 4, 24, 11)], [bx16(12, 0, 5, 16, 24, 11)], [bx16(5, 0, 0, 11, 24, 4)], [bx16(5, 0, 12, 11, 24, 16)]] });
blk('glass_pane', 'Glass Pane', ['glass', 'glass', 'glass'], { h: 0.3, drop: null, shape: 'box', conn: 3, edge: 'pane_edge',
  post: [bx16(7, 0, 7, 9, 16, 9)], arms: [[bx16(0, 0, 7, 7, 16, 9)], [bx16(9, 0, 7, 16, 16, 9)], [bx16(7, 0, 0, 9, 16, 7)], [bx16(7, 0, 9, 9, 16, 16)]] });
// doors: lower half carries facing (panel edge) + open state; the upper half is one id that copies the lower half's shape
for (let open = 0; open < 2; open++) for (let f = 0; f < 4; f++)
  blk('oak_door' + (f || open ? '_' + f + (open ? 'o' : '') : ''), 'Oak Door', ['door_lower', 'door_lower', 'door_lower'], { h: 3, tool: 'axe', fuel: 10, shape: 'box',
    boxes: [edgePanel(open ? [2, 3, 1, 0][f] : f, 3)], door: { f, open }, hidden: f || open ? 1 : 0, drop: 'oak_door', icon: 'door_item', stack: 16 });
blk('oak_door_top', 'Oak Door', ['door_upper', 'door_upper', 'door_upper'], { h: 3, tool: 'axe', shape: 'box', boxes: [edgePanel(0, 3)], doorTop: 1, hidden: 1, drop: null });
for (let open = 0; open < 2; open++) for (let f = 0; f < 4; f++)
  blk('oak_trapdoor' + (f || open ? '_' + f + (open ? 'o' : '') : ''), 'Oak Trapdoor', ['trapdoor', 'trapdoor', 'trapdoor'], { h: 3, tool: 'axe', fuel: 15, shape: 'box',
    boxes: [open ? edgePanel(f, 3) : bx16(0, 0, 0, 16, 3, 16)], trapdoor: { f, open }, hidden: f || open ? 1 : 0, drop: 'oak_trapdoor' });
for (let f = 0; f < 4; f++)
  blk('ladder' + (f ? '_' + f : ''), 'Ladder', ['ladder', 'ladder', 'ladder'], { h: 0.4, tool: 'axe', fuel: 5, shape: 'box', boxes: [edgePanel(f, 1)], cboxes: [edgePanel(f, 3)],
    ladder: f, hidden: f ? 1 : 0, drop: 'ladder', icon: 'ladder' });
blk('lantern', 'Lantern', ['lantern', 'lantern', 'lantern'], { h: 3.5, tool: 'pickaxe', light: 15, shape: 'box', boxes: [bx16(5, 0, 5, 11, 7, 11), bx16(6, 7, 6, 10, 9, 10)], lantern: 0, icon: 'lantern' });
blk('lantern_hanging', 'Lantern', ['lantern', 'lantern', 'lantern'], { h: 3.5, tool: 'pickaxe', light: 15, shape: 'box',
  boxes: [bx16(5, 1, 5, 11, 8, 11, 1), bx16(6, 8, 6, 10, 10, 10, 1), bx16(7, 10, 7, 9, 16, 9)], lantern: 1, hidden: 1, drop: 'lantern', icon: 'lantern' });
// double slabs: two merged halves keep their identity (break -> 2 slabs; stone shows smooth stone like vanilla)
for (const [k, N, base] of SLAB_MATS)
  blk(k + '_double_slab', 'Double ' + N + ' Slab', base === 'stone' ? B[BL.smooth_stone].t : B[BL[base]].t,
    shp(base, { hidden: 1, dslab: BL[k + '_slab'], drop: () => [k + '_slab', 2] }));
for (const [k] of SLAB_MATS) { const d = B[BL[k + '_double_slab']]; B[BL[k + '_slab']].dfull = B[BL[k + '_slab_top']].dfull = d.id; d.item = BL[k + '_slab']; }
// ---- round 7: swamp / taiga detail (append only) ----
blk('vine', 'Vines', ['vine', 'vine', 'vine'], { h: 0.2, shape: 'cross', transp: 1, tool: 'axe', drop: null, replace: 1 });
blk('lily_pad', 'Lily Pad', ['lily_pad', 'lily_pad', 'lily_pad'], { h: 0, shape: 'box', boxes: [bx16(0, 0, 0, 16, 1, 16)], cboxes: [bx16(0, 0, 0, 16, 1.5, 16)] });
blk('red_mushroom', 'Red Mushroom', ['red_mushroom', 'red_mushroom', 'red_mushroom'], { h: 0, shape: 'cross', transp: 1 });
blk('brown_mushroom', 'Brown Mushroom', ['brown_mushroom', 'brown_mushroom', 'brown_mushroom'], { h: 0, shape: 'cross', transp: 1 });
blk('dead_bush', 'Dead Bush', ['dead_bush', 'dead_bush', 'dead_bush'], { h: 0, shape: 'cross', transp: 1, fuel: 5, drop: () => ['stick', 1 + (Math.random() * 2 | 0)], replace: 1 });
blk('coarse_dirt', 'Coarse Dirt', ['coarse_dirt', 'coarse_dirt', 'coarse_dirt'], { h: 0.5, tool: 'shovel' });
blk('pale_spruce_leaves', 'Spruce Leaves', ['pale_spruce_leaves', 'pale_spruce_leaves', 'pale_spruce_leaves'], { h: 0.2, transp: 1, leaves: 1, drop: null });
blk('campfire', 'Campfire', ['campfire', 'campfire', 'campfire'], { h: 2, shape: 'cross', transp: 1, tool: 'axe', light: 14, notint: 1, flame: 1, anySoil: 1, campfire: 1, drop: () => ['coal', 2] });
if (B.length > 256) throw new Error('legacy block ids must stay < 256');
// ---- round 8: DIMENSIONS (Nether / End). ID SCHEME: ids 1..255 are the legacy blocks, 256..1023 are ITEMS (unchanged, so every
// old save keeps loading as-is), and new blocks continue at 1024..4095 (B is sparse in between). Always use isBlockId(id) instead of
// the old "id < 256" test. Chunk storage is Uint16Array; the path tracer volume stores ids as RG8 (id = r + g * 256).
B.length = BLOCK_ID2;
const NETHER_SOIL = ['crimson_nylium', 'warped_nylium', 'soul_soil', 'soul_sand', 'netherrack'];
blk('crimson_nylium', 'Crimson Nylium', ['crimson_nylium', 'crimson_nylium_side', 'netherrack'], { h: 0.4, tool: 'pickaxe', tier: 1, drop: 'netherrack' });
blk('warped_nylium', 'Warped Nylium', ['warped_nylium', 'warped_nylium_side', 'netherrack'], { h: 0.4, tool: 'pickaxe', tier: 1, drop: 'netherrack' });
blk('crimson_stem', 'Crimson Stem', ['crimson_stem_top', 'crimson_stem', 'crimson_stem_top'], { h: 2, tool: 'axe' });
blk('warped_stem', 'Warped Stem', ['warped_stem_top', 'warped_stem', 'warped_stem_top'], { h: 2, tool: 'axe' });
cube('nether_wart_block', 'Nether Wart Block', 'nether_wart_block', { h: 1 });
cube('warped_wart_block', 'Warped Wart Block', 'warped_wart_block', { h: 1 });
for (const k of ['crimson_fungus', 'warped_fungus']) blk(k, k === 'crimson_fungus' ? 'Crimson Fungus' : 'Warped Fungus', [k, k, k], { h: 0, shape: 'cross', transp: 1, notint: 1, soil: NETHER_SOIL });
for (const k of ['crimson_roots', 'warped_roots']) blk(k, k === 'crimson_roots' ? 'Crimson Roots' : 'Warped Roots', [k, k, k], { h: 0, shape: 'cross', transp: 1, notint: 1, replace: 1, soil: NETHER_SOIL });
blk('weeping_vines', 'Weeping Vines', ['weeping_vines', 'weeping_vines', 'weeping_vines'], { h: 0, shape: 'cross', transp: 1, notint: 1, drop: null, replace: 1 });
cube('soul_sand', 'Soul Sand', 'soul_sand', { h: 0.5, tool: 'shovel' });
cube('soul_soil', 'Soul Soil', 'soul_soil', { h: 0.5, tool: 'shovel' });
cube('nether_quartz_ore', 'Nether Quartz Ore', 'nether_quartz_ore', { h: 3, tool: 'pickaxe', tier: 1, drop: 'quartz' });
cube('nether_gold_ore', 'Nether Gold Ore', 'nether_gold_ore', { h: 3, tool: 'pickaxe', tier: 1, drop: () => ['gold_ingot', Math.random() < 0.5 ? 1 : 2] });
cube('magma_block', 'Magma Block', 'magma', { h: 0.5, tool: 'pickaxe', tier: 1, light: 3, magma: 1 });
// nether portal: a 4px-thick glowing sheet in the middle of the cell, no collision; one id per axis (sheet along x / along z)
blk('nether_portal', 'Nether Portal', ['nether_portal', 'nether_portal', 'nether_portal'], { h: -1, shape: 'box', boxes: [bx16(0, 0, 6, 16, 16, 10)], cboxes: [], light: 11, portal: 1, hidden: 1, drop: null, icon: 'nether_portal' });
blk('nether_portal_z', 'Nether Portal', ['nether_portal', 'nether_portal', 'nether_portal'], { h: -1, shape: 'box', boxes: [bx16(6, 0, 0, 10, 16, 16)], cboxes: [], light: 11, portal: 2, hidden: 1, drop: null, icon: 'nether_portal' });
blk('end_portal_frame', 'End Portal Frame', ['end_portal_frame_top', 'end_portal_frame_side', 'end_stone'], { h: 25, tool: 'pickaxe', tier: 3, light: 1 });
blk('end_portal', 'End Portal', ['end_portal', 'end_portal', 'end_portal'], { h: -1, shape: 'box', boxes: [bx16(0, 0, 0, 16, 12, 16)], cboxes: [], light: 15, endPortal: 1, hidden: 1, drop: null, icon: 'end_portal' });
blk('chorus_plant', 'Chorus Plant', ['chorus_plant', 'chorus_plant', 'chorus_plant'], { h: 0.4, shape: 'cross', transp: 1, notint: 1, tool: 'axe', soil: ['end_stone', 'chorus_plant'], drop: () => Math.random() < 0.5 ? ['chorus_fruit', 1] : null });
blk('chorus_flower', 'Chorus Flower', ['chorus_flower', 'chorus_flower', 'chorus_flower'], { h: 0.4, shape: 'cross', transp: 1, notint: 1, tool: 'axe', light: 4, soil: ['end_stone', 'chorus_plant'] });
blk('end_rod', 'End Rod', ['end_rod', 'end_rod', 'end_rod'], { h: 0, shape: 'torch', transp: 1, light: 14 });
blk('crying_obsidian', 'Crying Obsidian', ['crying_obsidian', 'crying_obsidian', 'crying_obsidian'], { h: 50, tool: 'pickaxe', tier: 4, light: 10 });
blk('ancient_debris', 'Ancient Debris', ['ancient_debris_top', 'ancient_debris_side', 'ancient_debris_top'], { h: 30, tool: 'pickaxe', tier: 3, drop: () => ['diamond', 2] });
// ---- mirror (appended LAST so every existing block id stays put): every face is a silver-framed looking glass.
// Shader mode draws a real-time planar reflection (js/mesher.js MIRROR); fast mode a cheaper low-res one.
blk('mirror', 'Mirror', ['mirror', 'mirror', 'mirror'], { h: 0.6, tool: 'pickaxe' });
// ---- flowing water (appended so ids stay put): no block metadata, so each flow level is its own id. level 1..7 spread
// horizontally from a source (water = level 0), 8 = falling column (full height). Hidden, drop nothing, same 'water' tile/layer.
for (let l = 1; l <= 8; l++) blk('water_flow_' + l, 'Flowing Water', ['water', 'water', 'water'], { h: -1, liquid: 1, transp: 1, hidden: 1, drop: null, flow: l });
// ---- fire (appended so ids stay put): fire is a flickering emissive cross that spreads to flammable blocks (js/decor.js FIRE);
// an unlit campfire is the same model without flames (relit with flint and steel, put out with water / a shovel)
blk('fire', 'Fire', ['fire', 'fire', 'fire'], { h: 0, shape: 'cross', transp: 1, light: 15, notint: 1, flame: 1, anySoil: 1, fire: 1, replace: 1, drop: null });
blk('campfire_out', 'Unlit Campfire', ['campfire_out', 'campfire_out', 'campfire_out'], { h: 2, shape: 'cross', transp: 1, tool: 'axe', notint: 1, anySoil: 1, campfire: 2, drop: () => ['coal', 2] });
// ---- water colours (appended so ids stay put). No per-block metadata exists (saves, block edits and the mesh worker all
// carry plain block ids), so each water colour is its own id set: colour c > 0 gets a source + 8 flow levels.
// Colour 0 = the original clean water ids. [key, name, rgb 0..1, murk 0..1 (absorption / scattering), mix weight]
const WATER_PAL = [['clean', 'Water', [0.20, 0.42, 0.80], 0, 1], ['muddy', 'Muddy Water', [0.45, 0.32, 0.17], 0.9, 1.6],
  ['swamp', 'Swamp Water', [0.30, 0.38, 0.17], 0.6, 1.4], ['turquoise', 'Turquoise Water', [0.16, 0.74, 0.70], 0, 1],
  ['murky', 'Murky Water', [0.20, 0.40, 0.36], 0.35, 1.2]];
for (const [c, rgb] of [['white', 0xF9FFFE], ['orange', 0xF9801D], ['magenta', 0xC74EBD], ['light_blue', 0x3AB3DA], ['yellow', 0xFED83D],
  ['lime', 0x80C71F], ['pink', 0xF38BAA], ['gray', 0x474F52], ['light_gray', 0x9D9D97], ['cyan', 0x169C9C], ['purple', 0x8932B8],
  ['blue', 0x3C44AA], ['brown', 0x835432], ['green', 0x5E7C16], ['red', 0xB02E26], ['black', 0x1D1D21]])
  WATER_PAL.push([c, 'Water', [(rgb >> 16 & 255) / 255, (rgb >> 8 & 255) / 255, (rgb & 255) / 255], 0.2, 1.8]);
const WATER_ID = new Uint16Array(WATER_PAL.length * 9);   // [colour * 9 + level] -> block id
for (let c = 1; c < WATER_PAL.length; c++) {
  const k = WATER_PAL[c][0], n = WATER_PAL[c][1];
  blk('water_' + k, n, ['water', 'water', 'water'], { h: -1, liquid: 1, transp: 1, hidden: 1, drop: null, wcol: c });
  for (let l = 1; l <= 8; l++) blk('water_' + k + '_flow_' + l, 'Flowing ' + n, ['water', 'water', 'water'], { h: -1, liquid: 1, transp: 1, hidden: 1, drop: null, flow: l, wcol: c });
}
// flammability [encouragement, flammability] (Minecraft values): how readily fire spreads next to it / burns it away
for (const d of B) if (d && !d.liquid && !/crimson|warped|nether|soul|chorus|amethyst|dripstone|glow_|mushroom|coral|cactus|campfire|^fire$/.test(d.key)) {
  if (d.leaves) d.flam = [30, 60];
  else if (/wool|hay|tnt/.test(d.key)) d.flam = [30, 60];
  else if (/bookshelf/.test(d.key)) d.flam = [30, 20];
  else if (d.shape === 'cross' || d.key === 'vine') d.flam = [60, 100];
  else if (/log|_wood$|stem/.test(d.key)) d.flam = [5, 5];
  else if (/plank|oak_|spruce_|birch_|cherry_|^table$|chest|ladder|fence|door/.test(d.key) && d.tool === 'axe') d.flam = [5, 20];
}
const WATER_LVL = new Int8Array(4096).fill(-1);   // -1 = not water, 0 = source, 1..7 flowing, 8 = falling
const WATER_COL = new Int8Array(4096).fill(-1);   // water colour index (WATER_PAL), -1 = not water
for (let c = 0; c < WATER_PAL.length; c++) for (let l = 0; l <= 8; l++) {
  const k = c ? 'water_' + WATER_PAL[c][0] : 'water', id = BL[l ? k + '_flow_' + l : k];
  WATER_ID[c * 9 + l] = id; WATER_LVL[id] = l; WATER_COL[id] = c;
}
const isWater = id => WATER_LVL[id] >= 0;
const isWaterSource = id => WATER_LVL[id] === 0;
const waterOfLevel = (l, c = 0) => WATER_ID[(c > 0 ? c : 0) * 9 + l];
// nearest palette colour to a weighted rgb + murk mix; allow = bitmask of candidate colours (default: the natural ones 0..4)
function waterNearest(r, g, b, m, allow = 31) {
  let best = 0, bd = 1e9;
  for (let c = 0; c < WATER_PAL.length; c++) {
    if (!(allow >> c & 1)) continue;
    const P = WATER_PAL[c], q = P[2], d = (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2 + 0.5 * (P[3] - m) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
// ---- round 9: farming and beds (append only: saved ids must not move) ----
for (let wet = 0; wet < 2; wet++)
  blk(wet ? 'farmland_wet' : 'farmland', wet ? 'Moist Farmland' : 'Farmland',
    [wet ? 'farmland_wet_top' : 'farmland_top', wet ? 'farmland_wet_side' : 'farmland_side', 'dirt'],
    { h: 0.6, tool: 'shovel', drop: 'dirt', farmland: 1 });
const CROP_DEFS = [
  ['wheat', 'Wheat', [['wheat', 1], ['seeds', () => Math.random() < 0.6 ? 2 : 1]]],
  ['carrot', 'Carrots', [['carrot', () => 1 + (Math.random() * 2 | 0)]]],
  ['potato', 'Potatoes', [['potato', () => 1 + (Math.random() * 2 | 0)]]],
];
for (const [k, name, ripe] of CROP_DEFS) for (let st = 0; st < 4; st++) {
  const tex = k + '_' + st;
  blk(k + '_stage_' + st, st === 3 ? 'Ripe ' + name : name, [tex, tex, tex], {
    h: 0, shape: 'cross', transp: 1, notint: 1, hidden: st ? 1 : 0, crop: k, stage: st,
    soil: ['farmland', 'farmland_wet'],
    drop: st === 3 ? () => ripe.map(([key, n]) => [key, typeof n === 'function' ? n() : n])
      : () => [[k === 'wheat' ? 'seeds' : k, 1]],
  });
}
for (let f = 0; f < 4; f++) for (let head = 0; head < 2; head++) {
  const key = 'bed_' + (head ? 'head' : 'foot') + '_' + f;
  blk(key, 'Red Bed', [head ? 'bed_top_head' : 'bed_top', 'bed_side', 'planks'], {
    h: 0.2, shape: 'box', boxes: [bx16(0, 0, 0, 16, 9, 16)], cboxes: [bx16(0, 0, 0, 16, 9, 16)],
    bed: { f, head }, hidden: 1, drop: 'bed', icon: 'bed', stack: 1,
  });
}
// chests face a fixed direction (0 -x, 1 +x, 2 -z, 3 +z); the lid hinges on the opposite side
const CHEST_OF = [];
for (let f = 0; f < 4; f++) {
  const key = 'chest_' + ['w', 'e', 'n', 's'][f];
  blk(key, 'Chest', ['chest_top', 'chest_side', 'chest_top'], {
    h: 2.5, tool: 'axe', front: 'chest_front', frontDir: f, chestDir: f, use: 'chest', fuel: 15, hidden: 1, drop: 'chest',
  });
  CHEST_OF[f] = BL[key];
}
// ---- round 10: the extended block set (append only: ids continue after everything above, so saves are unaffected) ----
const EXT_START = B.length;
const EXT_COLORS = Object.keys(DYE_NAMES);
const EXT_GLOW = { white: [1, 0.96, 0.9], orange: [1, 0.55, 0.12], magenta: [0.95, 0.35, 0.9], light_blue: [0.35, 0.75, 1], yellow: [1, 0.85, 0.2], lime: [0.5, 0.95, 0.2], pink: [1, 0.55, 0.72],
  gray: [0.5, 0.55, 0.6], light_gray: [0.75, 0.75, 0.72], cyan: [0.15, 0.85, 0.9], purple: [0.65, 0.25, 0.95], blue: [0.28, 0.35, 1], brown: [0.75, 0.46, 0.24], green: [0.3, 0.75, 0.2], red: [1, 0.2, 0.16], black: [0.35, 0.25, 0.55] };
const extName = key => key.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const add = (key, n, tex, o) => { if (BL[key] === undefined) blk(key, n, Array.isArray(tex) ? tex : [tex, tex, tex], o); };
const STONEY = { h: 1.5, tool: 'pickaxe', tier: 1 }, WOODY = { h: 2, tool: 'axe', fuel: 15 };

for (const c of EXT_COLORS) {
  const N = DYE_NAMES[c];
  add('glass_' + c, N + ' Stained Glass', 'glass_' + c, { h: 0.3, transp: 1, drop: null });
  add('glass_pane_' + c, N + ' Stained Glass Pane', 'glass_' + c, { h: 0.3, drop: null, shape: 'box', conn: 3,
    post: [bx16(7, 0, 7, 9, 16, 9)], arms: [[bx16(0, 0, 7, 7, 16, 9)], [bx16(9, 0, 7, 16, 16, 9)], [bx16(7, 0, 0, 9, 16, 7)], [bx16(7, 0, 9, 9, 16, 16)]] });
  add('lamp_' + c, N + ' Lamp', 'lamp_' + c, { h: 0.5, light: 15, glow: EXT_GLOW[c] });
  add('bricks_' + c, N + ' Bricks', 'bricks_' + c, STONEY);
  add('terracotta_' + c, N + ' Terracotta', 'terracotta_' + c, STONEY);
  add('glazed_' + c, N + ' Glazed Terracotta', 'glazed_' + c, STONEY);
  const wool = c === 'white' ? 'wool' : 'wool_' + c;
  add('carpet_' + c, N + ' Carpet', wool, { h: 0.1, fuel: 3, shape: 'box', boxes: [bx16(0, 0, 0, 16, 1, 16)] });
}

const EXT_WOODS = ['jungle', 'acacia', 'mangrove', 'bamboo', 'crimson', 'warped'];
for (const k of EXT_WOODS) add(k + '_planks', extName(k) + ' Planks', k + '_planks', WOODY);
for (const k of ['jungle', 'acacia', 'mangrove', 'bamboo']) {
  const noun = k === 'bamboo' ? 'Block' : 'Log';
  add(k + '_log', extName(k) + ' ' + noun, [k + '_top', k + '_log', k + '_top'], WOODY);
  add('stripped_' + k + '_log', 'Stripped ' + extName(k) + ' ' + noun, [k + '_top', 'stripped_' + k, k + '_top'], WOODY);
}
add('stripped_dark_oak_log', 'Stripped Dark Oak Log', ['dark_oak_top', 'stripped_dark_oak', 'dark_oak_top'], WOODY);
for (const k of ['jungle', 'acacia', 'mangrove', 'azalea', 'flowering_azalea', 'autumn']) add(k + '_leaves', extName(k) + ' Leaves', k + '_leaves', { h: 0.2, transp: 1, leaves: 1, notint: 1, drop: null });

for (const k of ['deepslate', 'cobbled_deepslate', 'polished_deepslate', 'deepslate_bricks', 'deepslate_tiles', 'chiseled_deepslate', 'tuff', 'polished_tuff', 'tuff_bricks', 'packed_mud', 'mud_bricks',
  'smooth_basalt', 'polished_basalt', 'blackstone_bricks', 'gilded_blackstone', 'smooth_quartz', 'quartz_bricks', 'red_nether_bricks', 'cracked_nether_bricks', 'cut_sandstone', 'cut_red_sandstone',
  'marble', 'black_marble', 'green_marble', 'marble_bricks', 'limestone', 'limestone_bricks', 'slate', 'paving', 'amethyst_bricks', 'obsidian_bricks', 'ice_bricks', 'snow_bricks',
  'red_shingles', 'blue_shingles', 'green_shingles', 'black_shingles', 'brown_shingles', 'checker_tiles', 'red_checker_tiles', 'blue_checker_tiles', 'green_checker_tiles',
  'cut_copper', 'cut_exposed_copper', 'cut_weathered_copper', 'cut_oxidized_copper']) add(k, extName(k), k, STONEY);
add('mud', 'Mud', 'mud', { h: 0.5, tool: 'shovel' });
for (const [k, N] of [['lapis_block', 'Block of Lapis'], ['redstone_block', 'Block of Redstone'], ['netherite_block', 'Block of Netherite'], ['raw_iron_block', 'Block of Raw Iron'], ['raw_gold_block', 'Block of Raw Gold'],
  ['raw_copper_block', 'Block of Raw Copper'], ['steel_block', 'Block of Steel'], ['bronze_block', 'Block of Bronze'], ['silver_block', 'Block of Silver'], ['ruby_block', 'Block of Ruby'], ['sapphire_block', 'Block of Sapphire'], ['topaz_block', 'Block of Topaz']]) {
  add(k, N, k, { h: 4, tool: 'pickaxe', tier: 2 });
}
for (const k of ['sponge', 'wet_sponge', 'honey_block', 'slime_block', 'dried_kelp_block', 'thatch']) add(k, extName(k), k, { h: 0.6, fuel: k === 'thatch' || k === 'dried_kelp_block' ? 20 : 0 });
add('honeycomb_block', 'Honeycomb Block', 'honeycomb_block', { h: 0.6 });
add('bone_block', 'Bone Block', ['bone_block_top', 'bone_block_side', 'bone_block_top'], STONEY);
add('target_block', 'Target', 'target_block', { h: 0.5 });
add('barrel', 'Barrel', ['barrel_top', 'barrel_side', 'barrel_top'], WOODY);
add('crate', 'Wooden Crate', 'crate', WOODY);
add('note_block', 'Note Block', 'note_block', WOODY);
add('paper_lantern', 'Paper Lantern', 'paper_lantern', { h: 0.3, light: 14, glow: [1, 0.55, 0.25] });
add('crystal_lamp', 'Crystal Lamp', 'crystal_lamp', { h: 0.5, light: 15, glow: [0.6, 0.85, 1] });
add('moon_lamp', 'Moon Lamp', 'moon_lamp', { h: 0.5, light: 12, glow: [0.85, 0.88, 0.8] });
add('circuit_block', 'Circuit Block', 'circuit_block', { h: 2, tool: 'pickaxe', tier: 1, light: 6, glow: [0.35, 0.95, 0.7] });
add('rainbow_block', 'Rainbow Block', 'rainbow_block', { h: 0.8 });
add('galaxy_block', 'Galaxy Block', 'galaxy_block', { h: 2, tool: 'pickaxe', tier: 1, light: 7, glow: [0.6, 0.35, 0.9] });

// slabs, stairs, walls and fences for old and new materials
const EXT_PLANKS = ['spruce', 'birch', 'cherry', 'dark_oak', ...EXT_WOODS].map(k => [k, extName(k), k + '_planks']);
const EXT_MASONRY = ['cobbled_deepslate', 'polished_deepslate', 'deepslate_bricks', 'deepslate_tiles', 'tuff', 'tuff_bricks', 'mud_bricks', 'blackstone_bricks', 'polished_blackstone', 'smooth_quartz', 'quartz_bricks',
  'red_sandstone', 'nether_bricks', 'red_nether_bricks', 'prismarine', 'prismarine_bricks', 'dark_prismarine', 'purpur_block', 'end_stone_bricks', 'mossy_cobble', 'mossy_stone_bricks', 'andesite', 'diorite', 'granite',
  'marble', 'black_marble', 'marble_bricks', 'limestone_bricks', 'slate', 'red_shingles', 'blue_shingles', 'green_shingles', 'black_shingles', 'brown_shingles']
  .map(k => [k.replace(/_block$/, '').replace(/bricks$/, 'brick').replace(/tiles$/, 'tile').replace(/shingles$/, 'shingle'), B[BL[k]].n.replace(/Bricks$/, 'Brick').replace(/Tiles$/, 'Tile').replace(/Shingles$/, 'Shingle').replace(/ Block$/, ''), k]);
for (const [k, N, base] of [...EXT_PLANKS, ...EXT_MASONRY]) {
  const bt = B[BL[base]].t, slab = k + '_slab';
  if (BL[slab] !== undefined) continue;
  blk(slab, N + ' Slab', bt, shp(base, { shape: 'box', boxes: [bx16(0, 0, 0, 16, 8, 16)], slab: 0, full: BL[base], roof: 1, drop: slab }));
  blk(slab + '_top', N + ' Slab', bt, shp(base, { shape: 'box', boxes: [bx16(0, 8, 0, 16, 16, 16)], slab: 1, full: BL[base], roof: 1, hidden: 1, drop: slab }));
  blk(k + '_double_slab', 'Double ' + N + ' Slab', bt, shp(base, { hidden: 1, dslab: BL[slab], drop: () => [slab, 2] }));
  const dbl = B[BL[k + '_double_slab']]; B[BL[slab]].dfull = B[BL[slab + '_top']].dfull = dbl.id; dbl.item = BL[slab];
  for (let up = 0; up < 2; up++) for (let f = 0; f < 4; f++) {
    const key = k + '_stairs' + (f || up ? '_' + f + (up ? 'u' : '') : '');
    const boxes = up ? [bx16(0, 8, 0, 16, 16, 16), halfBox(f, 0, 8)] : [bx16(0, 0, 0, 16, 8, 16), halfBox(f, 8, 16)];
    blk(key, N + ' Stairs', bt, shp(base, { shape: 'box', boxes, stairs: { f, up, fam: k + '_stairs' }, roof: 1, hidden: f || up ? 1 : 0, drop: k + '_stairs' }));
  }
}
for (const [k, N, base] of [['stone_brick', 'Stone Brick', 'stone_bricks'], ['brick', 'Brick', 'bricks'], ['sandstone', 'Sandstone', 'sandstone'], ['mossy_cobble', 'Mossy Cobblestone', 'mossy_cobble'], ...EXT_MASONRY]) {
  const w = B[BL.cobble_wall];
  add(k + '_wall', N + ' Wall', B[BL[base]].t, shp(base, { shape: 'box', conn: 2, post: w.post, arms: w.arms, cpost: w.cpost }));
  if (B[BL[k + '_wall']] && !B[BL[k + '_wall']].carms) B[BL[k + '_wall']].carms = w.carms;
}
for (const [k, N, base] of EXT_PLANKS) {
  const f = B[BL.oak_fence];
  add(k + '_fence', N + ' Fence', B[BL[base]].t, { h: 2, tool: 'axe', fuel: 15, shape: 'box', conn: 1, post: f.post, arms: f.arms, cpost: f.cpost, carms: f.carms });
}
if (B.length > 4096) throw new Error('block ids must stay < 4096');
for (const d of B) if (d) {
  d.solid = !d.liquid && d.shape === 'cube';
  d.occ = d.shape === 'cube' && !d.transp && !d.liquid;
  if (d.shape !== 'cube') d.transp = 1;
}

// ================= SHAPES =================
// shapeBoxes(id, get, coll): the boxes of a 'box'-shape block (render/selection boxes, or collision boxes when coll),
// get(dx, dy, dz) returns the id of a neighbour relative to the block. Returns null for non-box shapes.
// Connecting shapes (fence/wall/pane) join neighbours of their own group, full opaque cubes (and panes also glass).
const JOIN = new Uint8Array(B.length), COVER = new Uint8Array(B.length * 6);
const SHAPE_EMPTY = [];
for (const d of B) if (d) {
  if (d.occ) JOIN[d.id] = 7;
  if (d.conn) JOIN[d.id] = 1 << (d.conn - 1);
  if (d.key === 'glass') JOIN[d.id] = 4;
  if (d.shape !== 'box') continue;
  if (d.conn) {                                                                 // precompute all 16 connection masks
    d.rm = []; d.cm = [];
    for (let m = 0; m < 16; m++) {
      const r = [...d.post], c = [...(d.cpost || d.post)];
      for (let f = 0; f < 4; f++) if (m >> f & 1) { r.push(...d.arms[f]); c.push(...(d.carms || d.arms)[f]); }
      if (!m) {                                                                 // lone pane: MC draws a plain cross-less post; fences/walls keep just the post
        if (d.conn === 3) { r.push(...d.arms[0], ...d.arms[1]); c.push(...d.arms[0], ...d.arms[1]); }
      }
      d.rm.push(r); d.cm.push(c);
    }
  }
  if (!d.cboxes) d.cboxes = d.boxes;
  // which of the 6 cell faces (FACES order: -x +x -y +y -z +z) are fully covered by opaque boxes (for neighbour culling)
  if (d.roof && d.boxes) for (let fi = 0; fi < 6; fi++) {
    const ax = fi >> 1, hi = fi & 1, ua = ax === 0 ? 1 : 0, ub = ax === 2 ? 1 : 2, g = new Uint8Array(64);
    for (const b of d.boxes) if (hi ? b[ax + 3] >= 1 : b[ax] <= 0)
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const pa = (i + 0.5) / 8, pb = (j + 0.5) / 8; if (pa > b[ua] && pa < b[ua + 3] && pb > b[ub] && pb < b[ub + 3]) g[i * 8 + j] = 1; }
    COVER[d.id * 6 + fi] = g.every(v => v) ? 1 : 0;
  }
}
function connMask(d, get) {
  let m = 0; const bit = 1 << (d.conn - 1);
  for (let f = 0; f < 4; f++) if (JOIN[get(HDIR[f][0], 0, HDIR[f][1])] & bit) m |= 1 << f;
  return m;
}
function shapeBoxes(id, get, coll) {
  const d = B[id]; if (!d || d.shape !== 'box') return null;
  if (d.conn) return (coll ? d.cm : d.rm)[connMask(d, get)];
  if (d.doorTop) { const lo = B[get(0, -1, 0)]; if (lo && lo.door) return lo.boxes; }
  return coll ? d.cboxes : d.boxes;
}
// world-space helper (collision/raycast/placement)
function shapeAt(x, y, z, id, coll) { return shapeBoxes(id, (dx, dy, dz) => getBlock(x + dx, y + dy, z + dz), coll); }
// variant lookup helpers used by placement/interaction
const SLAB_OF = {}, STAIRS_OF = {}, DOOR_OF = [], TRAP_OF = [], LADDER_OF = [];
for (const d of B) if (d) {
  if (d.slab !== undefined) (SLAB_OF[d.full] ||= [])[d.slab] = d.id;
  if (d.stairs) (STAIRS_OF[d.stairs.fam] ||= [])[d.stairs.up * 4 + d.stairs.f] = d.id;
  if (d.door) DOOR_OF[d.door.open * 4 + d.door.f] = d.id;
  if (d.trapdoor) TRAP_OF[d.trapdoor.open * 4 + d.trapdoor.f] = d.id;
  if (d.ladder !== undefined) LADDER_OF[d.ladder] = d.id;
}

// ================= ITEMS =================
const IT = {}, ITN = {};
let nextItem = ITEM_ID0;
function item(key, n, o = {}) {
  const d = Object.assign({ key, n, tile: TILE[o.tex || key], stack: 64 }, o);
  d.id = nextItem++; IT[d.id] = d; ITN[key] = d.id;
  if (nextItem > BLOCK_ID2) throw new Error('item ids must stay < ' + BLOCK_ID2);
}
item('stick', 'Stick', { fuel: 5 });
item('coal', 'Coal', { fuel: 80 });
item('iron_ingot', 'Iron Ingot');
item('gold_ingot', 'Gold Ingot');
item('diamond', 'Diamond');
const TIERS = { wood: [1, 2, 59, 0], stone: [2, 4, 131, 1], iron: [3, 6, 250, 2], gold: [1, 12, 32, 0], diamond: [4, 8, 1561, 3] };
const TNAME = { wood: 'Wooden', stone: 'Stone', iron: 'Iron', gold: 'Golden', diamond: 'Diamond' };
for (const m in TIERS) {
  const [tier, speed, dur, bonus] = TIERS[m];
  item(m + '_pickaxe', TNAME[m] + ' Pickaxe', { stack: 1, dur, tool: { type: 'pickaxe', tier, speed }, dmg: 2 + bonus, fuel: m === 'wood' ? 10 : 0 });
  item(m + '_axe', TNAME[m] + ' Axe', { stack: 1, dur, tool: { type: 'axe', tier, speed }, dmg: 3 + bonus, fuel: m === 'wood' ? 10 : 0 });
  item(m + '_shovel', TNAME[m] + ' Shovel', { stack: 1, dur, tool: { type: 'shovel', tier, speed }, dmg: 1.5 + bonus, fuel: m === 'wood' ? 10 : 0 });
  item(m + '_sword', TNAME[m] + ' Sword', { stack: 1, dur, tool: { type: 'sword', tier, speed: 1.5 }, dmg: 4 + bonus, fuel: m === 'wood' ? 10 : 0 });
}
item('porkchop', 'Raw Porkchop', { food: 3 });
item('cooked_porkchop', 'Cooked Porkchop', { food: 8 });
item('beef', 'Raw Beef', { food: 3 });
item('steak', 'Steak', { food: 8 });
item('rotten_flesh', 'Rotten Flesh', { food: 4 });
item('apple', 'Apple', { food: 4 });
item('bone', 'Bone');
item('gunpowder', 'Gunpowder');
item('string', 'String');
item('leather', 'Leather');
item('arrow', 'Arrow');

item('flint_and_steel', 'Flint and Steel', { stack: 1, dur: 64 });
item('quartz', 'Nether Quartz');
item('ender_eye', 'Eye of Ender');
item('chorus_fruit', 'Chorus Fruit', { food: 4 });
item('bucket', 'Bucket', { stack: 16 });
item('water_bucket', 'Water Bucket', { stack: 1 });
// coloured water buckets (water_bucket = clean) + dyes; appended so item ids stay put
const WBUCKET = [0];   // colour -> bucket item id
for (let c = 1; c < WATER_PAL.length; c++) { const k = WATER_PAL[c][0], dye = c >= 5; item('water_bucket_' + k, dye ? (k[0].toUpperCase() + k.slice(1).replace('_', ' ')) + ' Water Bucket' : WATER_PAL[c][1] + ' Bucket', { stack: 1, hidden: dye ? 1 : 0, wcol: c, tex: 'wbucket_' + k }); WBUCKET.push(ITN['water_bucket_' + k]); }
WBUCKET[0] = ITN.water_bucket; IT[ITN.water_bucket].wcol = 0;
const isWaterBucket = id => IT[id] !== undefined && IT[id].wcol !== undefined;
for (let c = 5; c < WATER_PAL.length; c++) { const k = WATER_PAL[c][0]; item('dye_' + k, (k[0].toUpperCase() + k.slice(1).replace('_', ' ')) + ' Dye', { dye: c, tex: 'dye_' + k }); }
// ---- round 9: farming, beds, armour (appended so every existing item id stays put) ----
for (const m in TIERS) item(m + '_hoe', TNAME[m] + ' Hoe', { stack: 1, dur: TIERS[m][2], tool: { type: 'hoe', tier: TIERS[m][0], speed: TIERS[m][1] }, hoe: 1, dmg: 1, fuel: m === 'wood' ? 10 : 0 });
item('seeds', 'Wheat Seeds');
item('wheat', 'Wheat');
item('carrot', 'Carrot', { food: 3 });
item('potato', 'Potato', { food: 1 });
item('baked_potato', 'Baked Potato', { food: 5 });
item('bread', 'Bread', { food: 5 });
item('bone_meal', 'Bone Meal');
item('bed', 'Red Bed', { stack: 1 });
const ARMOR_DEFS = {
  leather: { n: 'Leather', mat: 'leather', dur: [55, 80, 75, 65], pts: [1, 3, 2, 1] },
  iron: { n: 'Iron', mat: 'iron_ingot', dur: [165, 240, 225, 195], pts: [2, 6, 5, 2] },
  gold: { n: 'Golden', mat: 'gold_ingot', dur: [77, 112, 105, 91], pts: [2, 5, 3, 1] },
  diamond: { n: 'Diamond', mat: 'diamond', dur: [363, 528, 495, 429], pts: [3, 8, 6, 3] },
};
const ARMOR_PIECES = ['helmet', 'chestplate', 'leggings', 'boots'];
for (const m in ARMOR_DEFS) {
  const A = ARMOR_DEFS[m];
  ARMOR_PIECES.forEach((p, i) => item(m + '_' + p, A.n + ' ' + p[0].toUpperCase() + p.slice(1), { stack: 1, dur: A.dur[i], armor: { slot: i, points: A.pts[i] } }));
}
// ---- round 10: ranged weapons, fishing and shears ----
item('bow', 'Bow', { stack: 1, dur: 384 });
item('shears', 'Shears', { stack: 1, dur: 238, shears: 1 });
item('fishing_rod', 'Fishing Rod', { stack: 1, dur: 64 });
item('cod', 'Raw Cod', { food: 2 });
item('cooked_cod', 'Cooked Cod', { food: 5 });
item('salmon', 'Raw Salmon', { food: 2 });
item('cooked_salmon', 'Cooked Salmon', { food: 6 });
function itemDef(id) { return isBlockId(id) ? B[id] : IT[id]; }
function itemId(key) { return BL[key] ?? ITN[key]; }
function maxStack(id) { return itemDef(id).stack ?? 64; }
function fuelOf(id) { return itemDef(id)?.fuel || 0; }
// resolve string drops to ids
for (const d of B) if (d && typeof d.drop === 'string') d.drop = itemId(d.drop);
for (const d of B) if (d && d.shape === 'box') d.item = d.drop ?? d.id;   // shape variants: the base item they drop / pick as
for (const d of B) if (d && d.doorTop) d.item = BL.oak_door;

// ================= RECIPES =================
const RECIPES = [];
const LOGS = [BL.log, BL.spruce_log, BL.birch_log, BL.cherry_log];
function shaped(rows, keys, out, count = 1) {
  const k = {}; for (const c in keys) k[c] = [].concat(keys[c]).map(v => typeof v === 'string' ? itemId(v) : v);
  RECIPES.push({ rows, keys: k, out: itemId(out), count });
}
function shapeless(items, out, count = 1) { RECIPES.push({ shapeless: items.map(a => [].concat(a).map(v => typeof v === 'string' ? itemId(v) : v)), out: itemId(out), count }); }
const PLANKS = [BL.planks, BL.spruce_planks, BL.birch_planks, BL.cherry_planks, BL.dark_oak_planks];
[['log', 'planks'], ['stripped_oak_log', 'planks'], ['spruce_log', 'spruce_planks'], ['stripped_spruce_log', 'spruce_planks'], ['birch_log', 'birch_planks'],
 ['stripped_birch_log', 'birch_planks'], ['cherry_log', 'cherry_planks'], ['stripped_cherry_log', 'cherry_planks'], ['dark_oak_log', 'dark_oak_planks']].forEach(([l, p]) => shapeless([l], p, 4));
shaped(['P', 'P'], { P: PLANKS }, 'stick', 4);
shaped(['PP', 'PP'], { P: PLANKS }, 'table');
shaped(['C', 'S'], { C: 'coal', S: 'stick' }, 'torch', 4);
shaped(['CCC', 'C.C', 'CCC'], { C: 'cobble' }, 'furnace');
shaped(['PPP', 'P.P', 'PPP'], { P: PLANKS }, 'chest');
shaped(['SS', 'SS'], { S: 'stone' }, 'stone_bricks', 4);
shaped(['SS', 'SS'], { S: 'sand' }, 'sandstone');
shaped(['GSG', 'SGS', 'GSG'], { G: 'gunpowder', S: 'sand' }, 'tnt');
shaped(['SS', 'SS'], { S: 'string' }, 'wool');
shaped(['CC', 'CC'], { C: 'coal' }, 'glowstone');
shaped(['III', 'III', 'III'], { I: 'diamond' }, 'obsidian');
shaped(['F', 'S', 'T'], { F: 'gunpowder', S: 'stick', T: 'string' }, 'arrow', 4);
shaped(['BB', 'BB'], { B: 'cobble' }, 'bricks', 2);
shapeless(['cobble', 'moss_block'], 'mossy_cobble');
// ---- round 5 recipes: dyes come from flowers & friends ----
const WOOLS = Object.keys(DYE_NAMES).map(c => BL[c === 'white' ? 'wool' : 'wool_' + c]);
const woolOf = c => c === 'white' ? 'wool' : 'wool_' + c;
const DYE_SRC = { white: ['bone_meal'], orange: ['tulip_orange'], magenta: ['allium'], light_blue: ['blue_orchid'], yellow: ['flower_yellow'],
  lime: ['moss_block'], pink: ['tulip_pink'], gray: ['coal', 'bone'], light_gray: ['gravel', 'bone'], cyan: ['cornflower', 'cactus'],
  purple: ['cornflower', 'flower_red'], blue: ['cornflower'], brown: ['dirt'], green: ['cactus'], red: ['flower_red'], black: ['coal'] };
for (const c in DYE_SRC) {
  shapeless([WOOLS, ...DYE_SRC[c]], woolOf(c));                                                   // dye any wool
  shapeless(['sand', 'sand', 'sand', 'sand', 'gravel', 'gravel', 'gravel', 'gravel', woolOf(c)], 'concrete_' + c, 8);
}
for (const c in DYE_SRC) shapeless(DYE_SRC[c], 'dye_' + c, 2);   // dyes for tinting water (after the wool recipes so those win)
for (const c of TERRA_COLS) shaped(['TTT', 'TWT', 'TTT'], { T: 'terracotta', W: woolOf(c) }, 'terracotta_' + c, 8);
shaped(['PPP', 'LLL', 'PPP'], { P: PLANKS, L: 'leather' }, 'bookshelf');
shaped(['PGP', 'GGG', 'PGP'], { P: 'prismarine', G: 'glowstone' }, 'sea_lantern');
shapeless(['glow_mushroom', 'glowstone'], 'shroomlight');
shaped(['.B.', 'BGB', '.B.'], { B: 'bricks', G: 'glowstone' }, 'redstone_lamp');
shaped(['CC', 'CC'], { C: 'calcite' }, 'quartz_block');
shaped(['Q', 'Q'], { Q: 'quartz_block' }, 'quartz_pillar', 2);
shaped(['QQ', 'QQ'], { Q: 'quartz_pillar' }, 'chiseled_quartz', 4);
for (const s of ['andesite', 'diorite', 'granite', 'blackstone']) shaped(['SS', 'SS'], { S: s }, 'polished_' + s, 4);
shapeless(['cobble', 'calcite'], 'diorite', 2);
shapeless(['diorite', 'cobble'], 'andesite', 2);
shapeless(['diorite', 'clay'], 'granite', 2);
shaped(['GI', 'IG'], { G: 'gold_ingot', I: 'iron_ingot' }, 'copper_block', 2);
shapeless(['copper_block', 'moss_block'], 'exposed_copper');
shapeless(['exposed_copper', 'moss_block'], 'weathered_copper');
shapeless(['weathered_copper', 'moss_block'], 'oxidized_copper');
for (const [blkKey, ing] of [['iron_block', 'iron_ingot'], ['gold_block', 'gold_ingot'], ['diamond_block', 'diamond'], ['coal_block', 'coal'], ['emerald_block', 'emerald_ore'], ['hay_block', 'sugar_cane'], ['melon', 'apple']]) {
  shaped(['XXX', 'XXX', 'XXX'], { X: ing }, blkKey);
  if (blkKey !== 'hay_block' && blkKey !== 'melon') shapeless([blkKey], ing, 9);
}
shapeless(['pumpkin', 'torch'], 'jack_o_lantern');
shaped(['S', 'S'], { S: 'stone_bricks' }, 'chiseled_stone_bricks');
shapeless(['stone_bricks', 'moss_block'], 'mossy_stone_bricks');
shaped(['S', 'S'], { S: 'sandstone' }, 'chiseled_sandstone');
shapeless(['sand', 'flower_red'], 'red_sand');
shaped(['SS', 'SS'], { S: 'red_sand' }, 'red_sandstone');
shapeless(['cobble', 'rotten_flesh'], 'netherrack', 2);
shapeless(['cobble', 'coal'], 'blackstone', 2);
shaped(['CC', 'CC'], { C: 'coral_blue' }, 'prismarine', 4);
shaped(['PP', 'PP'], { P: 'prismarine' }, 'prismarine_bricks', 4);
shaped(['PPP', 'PCP', 'PPP'], { P: 'prismarine', C: 'coal' }, 'dark_prismarine', 8);
shapeless(['cobble', 'sand', 'bone'], 'end_stone', 2);
shaped(['EE', 'EE'], { E: 'end_stone' }, 'end_stone_bricks', 4);
shapeless(['end_stone', 'allium'], 'purpur_block', 2);
shaped(['P', 'P'], { P: 'purpur_block' }, 'purpur_pillar', 2);
shapeless(['log', 'coal'], 'dark_oak_log');
for (const [l, s] of [['log', 'stripped_oak_log'], ['spruce_log', 'stripped_spruce_log'], ['birch_log', 'stripped_birch_log'], ['cherry_log', 'stripped_cherry_log']])
  shaped(['L', 'L'], { L: l }, s, 2);
shaped(['III', 'III', 'III'], { I: 'packed_ice' }, 'blue_ice');
shaped(['III', 'III', 'III'], { I: 'ice' }, 'packed_ice');
const TOOLMAT = { wood: PLANKS, stone: 'cobble', iron: 'iron_ingot', gold: 'gold_ingot', diamond: 'diamond' };
for (const m in TOOLMAT) {
  const X = TOOLMAT[m];
  shaped(['XXX', '.S.', '.S.'], { X, S: 'stick' }, m + '_pickaxe');
  shaped(['XX', 'XS', '.S'], { X, S: 'stick' }, m + '_axe');
  shaped(['X', 'S', 'S'], { X, S: 'stick' }, m + '_shovel');
  shaped(['X', 'X', 'S'], { X, S: 'stick' }, m + '_sword');
}
// ---- round 6 shape recipes ----
for (const [k, , base] of SLAB_MATS) shaped(['XXX'], { X: base === 'planks' ? PLANKS : base }, k + '_slab', 6);
for (const [k, , base] of STAIR_MATS) shaped(['X..', 'XX.', 'XXX'], { X: base === 'planks' ? PLANKS : base }, k + '_stairs', 4);
shaped(['PSP', 'PSP'], { P: PLANKS, S: 'stick' }, 'oak_fence', 3);
shaped(['CCC', 'CCC'], { C: 'cobble' }, 'cobble_wall', 6);
shaped(['GGG', 'GGG'], { G: 'glass' }, 'glass_pane', 16);
shaped(['PP', 'PP', 'PP'], { P: PLANKS }, 'oak_door', 3);
shaped(['PPP', 'PPP'], { P: PLANKS }, 'oak_trapdoor', 2);
shaped(['S.S', 'SSS', 'S.S'], { S: 'stick' }, 'ladder', 3);
shaped(['.I.', 'ITI', '.I.'], { I: 'iron_ingot', T: 'torch' }, 'lantern');
shaped(['.I.', 'IGI', '.I.'], { I: 'iron_ingot', G: 'glass' }, 'mirror', 2);   // glass backed with silvered iron
// ---- round 8: dimension recipes
shapeless(['iron_ingot', 'gravel'], 'flint_and_steel');
shaped(['.S.', 'SCS', 'LLL'], { S: 'stick', C: 'coal', L: LOGS }, 'campfire');
shaped(['I.I', '.I.'], { I: 'iron_ingot' }, 'bucket');
shaped(['QQ', 'QQ'], { Q: 'quartz' }, 'quartz_block');
shapeless(['gunpowder', 'glowstone'], 'ender_eye');
shaped(['.E.', 'SSS'], { E: 'ender_eye', S: 'end_stone' }, 'end_portal_frame');
shapeless(['quartz', 'glowstone'], 'end_rod', 4);
shapeless(['crimson_stem'], 'dark_oak_planks', 4);
shapeless(['warped_stem'], 'dark_oak_planks', 4);
shapeless(['obsidian', 'amethyst_block'], 'crying_obsidian');
// ---- round 9: farming, beds, armour ----
for (const m in TOOLMAT) shaped(['XX', '.S', '.S'], { X: TOOLMAT[m], S: 'stick' }, m + '_hoe');
shaped(['WWW', 'PPP'], { W: WOOLS, P: PLANKS }, 'bed');
shapeless(['wheat', 'wheat', 'wheat'], 'bread');
shapeless(['bone'], 'bone_meal', 3);
const ARMOR_PATTERNS = { helmet: ['XXX', 'X.X'], chestplate: ['X.X', 'XXX', 'XXX'], leggings: ['XXX', 'X.X', 'X.X'], boots: ['X.X', 'X.X'] };
for (const m in ARMOR_DEFS) for (const p in ARMOR_PATTERNS)
  shaped(ARMOR_PATTERNS[p], { X: ARMOR_DEFS[m].mat }, m + '_' + p);
// ---- round 10: bows, shears, fishing ----
shaped(['..S', '.ST', 'S.T'], { S: 'string', T: 'stick' }, 'bow');
shaped(['.I', 'I.'], { I: 'iron_ingot' }, 'shears');
shaped(['..T', '.TS', 'T.S'], { T: 'stick', S: 'string' }, 'fishing_rod');
const SMELT = {};
[['sand', 'glass'], ['cobble', 'stone'], ['iron_ore', 'iron_ingot'], ['gold_ore', 'gold_ingot'], ['porkchop', 'cooked_porkchop'],
 ['beef', 'steak'], ['log', 'coal'], ['spruce_log', 'coal'], ['birch_log', 'coal'], ['cherry_log', 'coal'], ['clay', 'terracotta'], ['cactus', 'coal'], ['stone', 'smooth_stone'], ['dark_oak_log', 'coal'],
 ['stripped_oak_log', 'coal'], ['stripped_spruce_log', 'coal'], ['stripped_birch_log', 'coal'], ['stripped_cherry_log', 'coal'], ['stone_bricks', 'cracked_stone_bricks'],
 ['sandstone', 'smooth_sandstone'], ['red_sandstone', 'smooth_sandstone'], ['red_sand', 'glass'], ['netherrack', 'nether_bricks'], ['blackstone', 'basalt'],
 ['copper_block', 'exposed_copper'], ['nether_quartz_ore', 'quartz'], ['nether_gold_ore', 'gold_ingot'], ['soul_sand', 'glass'], ['ancient_debris', 'diamond'],
 ...Object.entries(GLAZED).map(([g, t]) => ['terracotta_' + t, 'glazed_' + g])].forEach(([a, b]) => SMELT[itemId(a)] = itemId(b));
SMELT[itemId('potato')] = itemId('baked_potato');
SMELT[itemId('cod')] = itemId('cooked_cod');
SMELT[itemId('salmon')] = itemId('cooked_salmon');

function matchRecipe(grid, w) {
  let minx = w, miny = w, maxx = -1, maxy = -1; const ids = [];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const s = grid[y * w + x]; if (!s) continue;
    minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); ids.push(s.id);
  }
  if (maxx < 0) return null;
  const bw = maxx - minx + 1, bh = maxy - miny + 1;
  for (const r of RECIPES) {
    if (r.shapeless) {
      if (ids.length !== r.shapeless.length) continue;
      const used = []; let ok = true;
      for (const opts of r.shapeless) { const j = ids.findIndex((id, k) => !used[k] && opts.includes(id)); if (j < 0) { ok = false; break; } used[j] = 1; }
      if (ok) return { id: r.out, count: r.count };
      continue;
    }
    if (r.rows.length !== bh || r.rows[0].length !== bw) continue;
    for (const mir of [false, true]) {
      let ok = true;
      for (let y = 0; y < bh && ok; y++) for (let x = 0; x < bw; x++) {
        const ch = r.rows[y][mir ? bw - 1 - x : x], s = grid[(miny + y) * w + minx + x];
        if (ch === '.') { if (s) { ok = false; break; } }
        else if (!s || !r.keys[ch].includes(s.id)) { ok = false; break; }
      }
      if (ok) return { id: r.out, count: r.count };
    }
  }
  return null;
}

// ---- recipes for the extended block set ----
{
  const first = RECIPES.length;
  const extPlanks = EXT_WOODS.map(k => BL[k + '_planks']);
  for (const r of RECIPES) {   // new planks work wherever any plank does (sticks, tables, boats...)
    const lists = r.keys ? Object.values(r.keys) : r.shapeless || [];
    for (const list of lists) if (list.includes(BL.planks) && list.includes(BL.spruce_planks)) list.push(...extPlanks.filter(id => !list.includes(id)));
  }
  for (const k of ['jungle', 'acacia', 'mangrove', 'bamboo']) for (const log of [k + '_log', 'stripped_' + k + '_log']) shapeless([log], k + '_planks', 4);
  shapeless(['crimson_stem'], 'crimson_planks', 4); shapeless(['warped_stem'], 'warped_planks', 4); shapeless(['stripped_dark_oak_log'], 'dark_oak_planks', 4);
  for (const c of EXT_COLORS) {
    const wool = c === 'white' ? 'wool' : 'wool_' + c;
    shaped(['GGG', 'GWG', 'GGG'], { G: 'glass', W: wool }, 'glass_' + c, 8);
    shaped(['GGG', 'GGG'], { G: 'glass_' + c }, 'glass_pane_' + c, 16);
    shaped(['.G.', 'GLG', '.G.'], { G: 'glass_' + c, L: 'glowstone' }, 'lamp_' + c, 4);
    shaped(['BBB', 'BWB', 'BBB'], { B: 'bricks', W: wool }, 'bricks_' + c, 8);
    shaped(['WW'], { W: wool }, 'carpet_' + c, 3);
  }
  for (const [from, to] of [['deepslate', 'polished_deepslate'], ['polished_deepslate', 'deepslate_bricks'], ['deepslate_bricks', 'deepslate_tiles'], ['tuff', 'polished_tuff'], ['polished_tuff', 'tuff_bricks'], ['packed_mud', 'mud_bricks'],
    ['marble', 'marble_bricks'], ['limestone', 'limestone_bricks'], ['quartz_block', 'quartz_bricks'], ['basalt', 'polished_basalt'], ['sandstone', 'cut_sandstone'], ['red_sandstone', 'cut_red_sandstone'],
    ['polished_blackstone', 'blackstone_bricks'], ['copper_block', 'cut_copper'], ['obsidian', 'obsidian_bricks'], ['packed_ice', 'ice_bricks'], ['amethyst_block', 'amethyst_bricks'], ['snow', 'snow_bricks']]) shaped(['XX', 'XX'], { X: from }, to, 4);
  for (const d of B) if (d && d.id >= EXT_START - 0) {
    if (d.slab === 0) shaped(['XXX'], { X: d.full }, d.key, 6);
    if (d.stairs && !d.hidden) { const full = BL[d.key.replace(/_stairs$/, '') + '_slab']; if (full) shaped(['X..', 'XX.', 'XXX'], { X: B[full].full }, d.key, 4); }
    if (d.conn === 2) { const base = B.findIndex(b => b && b.shape === 'cube' && b.t === d.t); if (base > 0) shaped(['XXX', 'XXX'], { X: base }, d.key, 6); }
    if (d.conn === 1) { const k = d.key.replace(/_fence$/, '') + '_planks'; if (BL[k]) shaped(['PSP', 'PSP'], { P: k, S: 'stick' }, d.key, 3); }
  }
  // specific families go first, so acacia planks make acacia stairs rather than matching the any-plank oak recipe
  RECIPES.unshift(...RECIPES.splice(first));
}
