'use strict';
// ================= RECORDED SOUNDS =================
// Real recordings (assets/sfx, credits in LICENSE-sounds.txt) played through the 3D engine. Until a file has loaded the
// older synthesised sound is used, so nothing is ever silent.
const SFX = (() => {
  const SETS = {"step_grass":["default_grass_footstep.1","default_grass_footstep.2","default_grass_footstep.3"],"step_dirt":["default_dirt_footstep.1","default_dirt_footstep.2"],"step_gravel":["default_gravel_footstep.1","default_gravel_footstep.2","default_gravel_footstep.3","default_gravel_footstep.4"],"step_sand":["default_sand_footstep.1","default_sand_footstep.2","default_sand_footstep.3"],"step_wood":["default_wood_footstep.1","default_wood_footstep.2"],"step_stone":["default_hard_footstep.1","default_hard_footstep.2","default_hard_footstep.3"],"step_metal":["default_metal_footstep.1","default_metal_footstep.2","default_metal_footstep.3"],"step_glass":["default_glass_footstep"],"step_water":["default_water_footstep.1","default_water_footstep.2","default_water_footstep.3"],"step_snow":["default_snow_footstep.1","default_snow_footstep.2","default_snow_footstep.3","default_snow_footstep.4","default_snow_footstep.5"],"step_wool":["mcl_sounds_cloth.1","mcl_sounds_cloth.2","mcl_sounds_cloth.3","mcl_sounds_cloth.4"],"dig_stone":["default_dig_cracky.1","default_dig_cracky.2","default_dig_cracky.3"],"dig_wood":["default_dig_choppy.1","default_dig_choppy.2","default_dig_choppy.3"],"dig_soft":["default_dig_crumbly"],"dig_plant":["default_dig_snappy"],"dig_metal":["default_dig_metal"],"break":["default_dug_node.1","default_dug_node.2"],"break_glass":["default_break_glass.1","default_break_glass.2","default_break_glass.3"],"break_metal":["default_dug_metal.1","default_dug_metal.2"],"break_gravel":["default_gravel_dug.1","default_gravel_dug.2","default_gravel_dug.3"],"place":["default_place_node.1","default_place_node.2","default_place_node.3"],"place_hard":["default_place_node_hard.1","default_place_node_hard.2"],"place_metal":["default_place_node_metal.1","default_place_node_metal.2"],"pickup":["item_drop_pickup"],"xp":["mcl_experience"],"levelup":["mcl_experience_level_up"],"eat":["mcl_hunger_bite.1","mcl_hunger_bite.2"],"hurt":["player_damage"],"fall":["player_falling_damage"],"door_open":["doors_door_open"],"door_close":["doors_door_close"],"chest_open":["default_chest_open"],"chest_close":["default_chest_close"],"bow":["mcl_bows_bow_shoot"],"arrow_hit":["mcl_bows_hit_other"],"equip":["mcl_armor_equip_generic"],"toolbreak":["default_tool_breaks"],"enchant":["mcl_enchanting_enchant.0","mcl_enchanting_enchant.1","mcl_enchanting_enchant.2"],"throw":["mcl_throwing_throw"],"shears":["mcl_tools_shears_cut"],"click":["mesecons_button_push"],"crit":["mcl_criticals_hit.0","mcl_criticals_hit.1","mcl_criticals_hit.2"],"goal":["awards_got_generic"],"explode":["tnt_explode"],"fuse":["tnt_ignite"],"flint":["fire_flint_and_steel"],"extinguish":["fire_extinguish_flame.1","fire_extinguish_flame.2","fire_extinguish_flame.3"],"fire":["fire_fire.1","fire_fire.2","fire_fire.3"],"furnace":["default_furnace_active"],"lava":["env_sounds_lava.1","env_sounds_lava.2"],"flowing":["env_sounds_water.1","env_sounds_water.2","env_sounds_water.3","env_sounds_water.4"],"bell":["mcl_bells_bell_stroke"],"thunder":["lightning_thunder.1","lightning_thunder.2","lightning_thunder.3"],"end_portal":["mcl_portals_open_end_portal"],"teleport":["mobs_mc_enderman_teleport_src"],"trade":["mobs_mc_villager_trade.1","mobs_mc_villager_trade.2","mobs_mc_villager_trade.3","mobs_mc_villager_trade.4"],"accept":["mobs_mc_villager_accept.1","mobs_mc_villager_accept.2"],"pig_idle":["mobs_pig"],"pig_hurt":["mobs_pig_angry"],"cow_idle":["mobs_mc_cow"],"cow_hurt":["mobs_mc_cow_hurt"],"sheep_idle":["mobs_mc_sheep_random.1","mobs_mc_sheep_random.2"],"sheep_hurt":["mobs_mc_sheep_damage"],"chicken_idle":["mobs_mc_chicken_buck.1","mobs_mc_chicken_buck.2","mobs_mc_chicken_buck.3"],"chicken_hurt":["mobs_mc_chicken_hurt"],"zombie_idle":["mobs_mc_zombie_growl"],"zombie_hurt":["mobs_mc_zombie_hurt"],"zombie_death":["mobs_mc_zombie_death"],"skeleton_idle":["mobs_mc_skeleton_random.1","mobs_mc_skeleton_random.2"],"skeleton_hurt":["mobs_mc_skeleton_hurt"],"skeleton_death":["mobs_mc_skeleton_death"],"creeper_hurt":["mobs_mc_creeper_hurt"],"creeper_death":["mobs_mc_creeper_death"],"wolf_idle":["mobs_mc_wolf_bark.1","mobs_mc_wolf_bark.2","mobs_mc_wolf_bark.3"],"wolf_hurt":["mobs_mc_wolf_hurt.1","mobs_mc_wolf_hurt.2","mobs_mc_wolf_hurt.3"],"wolf_death":["mobs_mc_wolf_death"],"rabbit_idle":["mobs_mc_rabbit_random.1","mobs_mc_rabbit_random.2","mobs_mc_rabbit_random.3","mobs_mc_rabbit_random.4"],"rabbit_hurt":["mobs_mc_rabbit_hurt.1","mobs_mc_rabbit_hurt.2","mobs_mc_rabbit_hurt.3"],"rabbit_death":["mobs_mc_rabbit_death.1","mobs_mc_rabbit_death.2","mobs_mc_rabbit_death.3"],"squid_idle":["mobs_mc_squid_flop.1","mobs_mc_squid_flop.2","mobs_mc_squid_flop.3","mobs_mc_squid_flop.4"],"squid_hurt":["mobs_mc_squid_hurt.1","mobs_mc_squid_hurt.2"],"squid_death":["mobs_mc_squid_death.1"],"villager_idle":["mobs_mc_villager.1","mobs_mc_villager.2","mobs_mc_villager.3","mobs_mc_villager.4","mobs_mc_villager.5","mobs_mc_villager.6","mobs_mc_villager.7"],"villager_hurt":["mobs_mc_villager_hurt.1","mobs_mc_villager_hurt.2"],"horse_idle":["mobs_mc_horse_random.1","mobs_mc_horse_random.2"],"horse_hurt":["mobs_mc_horse_hurt"],"horse_death":["mobs_mc_horse_death"],"spider_idle":["mobs_mc_spider_random"],"spider_hurt":["mobs_mc_spider_hurt.1","mobs_mc_spider_hurt.2","mobs_mc_spider_hurt.3"],"spider_death":["mobs_mc_spider_death"],"enderman_idle":["mobs_mc_enderman_random.1"],"enderman_hurt":["mobs_mc_enderman_hurt.1","mobs_mc_enderman_hurt.2","mobs_mc_enderman_hurt.3"],"enderman_death":["mobs_mc_enderman_death"],"golem_idle":["mobs_mc_iron_golem_random.1","mobs_mc_iron_golem_random.2"],"golem_hurt":["mobs_mc_iron_golem_clank_damage.1","mobs_mc_iron_golem_clank_damage.2","mobs_mc_iron_golem_clank_damage.3"],"golem_death":["mobs_mc_iron_golem_death"],"dragon_idle":["mobs_mc_ender_dragon_attack"],"dragon_hurt":["mobs_mc_ender_dragon_shoot"],"wolf_growl":["mobs_mc_wolf_growl"]};
  // loudness of each family relative to the volume the game asks for
  const GAIN = { step: 0.55, dig: 0.7, break: 1, place: 1, click: 0.35, pickup: 0.8, xp: 0.5, thunder: 1.2, explode: 1.1 };
  const buffers = new Map(), stats = {};
  let loading = false, failed = 0;

  function load() {
    if (loading || typeof AC === 'undefined' || !AC) return;
    loading = true;
    for (const name of new Set(Object.values(SETS).flat())) {
      fetch('assets/sfx/' + name + '.ogg')
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(data => new Promise((ok, no) => AC.decodeAudioData(data, ok, no)))
        .then(b => buffers.set(name, b))
        .catch(() => { failed++; });
    }
  }

  // category volume (Options > Sound mix)
  function mix(set, positional) {
    if (set.startsWith('step_')) return S.volSteps;
    if (/_(idle|hurt|death|growl)$/.test(set) && set !== 'break_glass') return S.volMobs;
    return positional ? S.volBlocks : S.volUi;
  }

  function play(set, x, y, z, vol = 1, rate) {
    const list = SETS[set];
    if (!list || typeof AC === 'undefined' || !AC) return false;
    load();
    const buffer = buffers.get(list[Math.floor(Math.random() * list.length)]);
    if (!buffer) return false;
    if (!S.volume) return true;
    const family = set.split('_')[0];
    const gain = Math.min(1.6, vol * (GAIN[set] ?? GAIN[family] ?? 1.2)) * S.volume * mix(set, x !== undefined);
    BCAUDIO.sample(buffer, x, y, z, gain, rate || 0.93 + Math.random() * 0.14, 'world');
    stats[set] = (stats[set] || 0) + 1;
    return true;
  }

  // which recording suits a block
  function block(kind, id) {
    const m = stepMat(id);
    if (kind === 'place') return m === 'stone' || m === 'gravel' ? 'place_hard' : m === 'metal' || m === 'glass' ? 'place_metal' : 'place';
    if (kind === 'break') {
      if (m === 'glass') return 'break_glass';
      if (m === 'metal') return 'break_metal';
      if (m === 'gravel' || m === 'sand') return 'break_gravel';
      if (m === 'grass' || m === 'leaves') return 'dig_plant';
      return m === 'wood' ? 'dig_wood' : 'break';
    }
    if (m === 'wood') return 'dig_wood';
    if (m === 'metal') return 'dig_metal';
    if (m === 'grass' || m === 'leaves' || m === 'wool') return 'dig_plant';
    return m === 'stone' || m === 'glass' ? 'dig_stone' : 'dig_soft';
  }

  const VOICE = { iron_golem: 'golem', fish: 'squid', fox: 'wolf' };
  const voiceOf = m => VOICE[m.type] || m.type;
  const pitch = m => (m.type === 'fox' ? 1.45 : 1) * (m.baby ? 1.4 : 1) * (0.94 + Math.random() * 0.12);
  function mobHit(m) {
    const v = voiceOf(m);
    return m.hp <= 0 && SETS[v + '_death'] ? v + '_death' : v + '_hurt';
  }

  const baseInit = initAudio;
  initAudio = function () { baseInit(); load(); };

  footstep = function (id, x, y, z, vol = 1, rate = 1) {
    if (typeof AC === 'undefined' || !AC || !S.volume || !id) return;
    const far = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    if (far > 24) return;
    let mat = typeof id === 'string' ? id : stepMat(id);
    if (mat === 'leaves') mat = 'grass';
    play('step_' + mat, x, y, z, vol, rate * (0.92 + Math.random() * 0.16));
  };

  mobVoice = function (m, dist) {
    if (dist > 24) return;
    const set = m.type === 'wolf' && m.angry > 0 ? 'wolf_growl' : voiceOf(m) + '_idle';
    play(set, m.pos.x, m.pos.y + m.def.h * 0.7, m.pos.z, m.type === 'squid' || m.type === 'fish' ? 0.35 : 0.8, pitch(m));
  };

  return { play, block, mobHit, load, stats, sets: Object.keys(SETS), state: () => ({ loaded: buffers.size, total: new Set(Object.values(SETS).flat()).size, failed }) };
})();

// A game sound with a recording: sndc(name, then the arguments of snd). An empty name means stay quiet.
function sndc(name, freq, dur, vol, x, y, z) {
  if (name === '') return;
  if (!SFX.play(name, x, y, z, vol)) snd(freq, dur, vol, x, y, z);
}
