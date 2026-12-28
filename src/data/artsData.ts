import type {
  ArtDefinition,
  ArtId,
  CultivationBonuses,
  EncounterChoice,
  FusionId,
  FusionRecipe,
  ImmortalFormTier,
  MeridianDefinition,
  MeridianId,
  RealmId,
  RelicDefinition,
  RelicId,
  RootDefinition,
  RootId,
  SchoolId,
} from "../types";

export const SCHOOL_META: Record<SchoolId, { name: string; color: string; short: string }> = {
  sword: { name: "太白剑宗", color: "#2B7A78", short: "剑" },
  array: { name: "乾坤阵道", color: "#C59B27", short: "阵" },
  thunder: { name: "紫霄雷法", color: "#5B4B8A", short: "雷" },
  fire: { name: "离火丹符", color: "#B83B2A", short: "符" },
};

export const MAIN_ART_IDS: ArtId[] = [
  "taibai_sword",
  "qiankun_disc",
  "purple_seal",
  "fire_furnace",
];

export const ARTS_DATA: Record<ArtId, ArtDefinition> = {
  // ====== 4 本命主修法宝 ======
  taibai_sword: {
    id: "taibai_sword",
    name: "太白飞剑",
    school: "sword",
    slot: "main",
    maxLevel: 5,
    color: "#2B7A78",
    summary: "本命青锋高低错落御空盘旋，自动穿刺近身墨妖。",
    levelNotes: [
      "御使 2 口飞剑，剑丝穿刺",
      "飞剑增至 3 口，伤害与航速提升",
      "飞剑增至 4 口，穿透力增强",
      "飞剑增至 5 口，剑意积蓄微增",
      "本命圆满：6 口飞剑纵横，可合道《青莲剑歌》",
    ],
  },
  qiankun_disc: {
    id: "qiankun_disc",
    name: "乾坤阵盘",
    school: "array",
    slot: "main",
    maxLevel: 5,
    color: "#C59B27",
    summary: "本命泥金阵盘周期荡开水墨八卦环，微聚牵引并切割妖潮，入定频次翻倍。",
    levelNotes: [
      "周期展开 5.5u 八卦镇压环",
      "阵环范围增至 6.6u，伤害提升",
      "附带轻微向心聚拢与迟滞效果",
      "阵环频次加快，范围增至 7.8u",
      "阵盘圆满：可与《乾坤定神诀》合道《周天星斗大阵》",
    ],
  },
  purple_seal: {
    id: "purple_seal",
    name: "紫霄雷印",
    school: "thunder",
    slot: "main",
    maxLevel: 5,
    color: "#5B4B8A",
    summary: "本命古篆雷印自动锁定四方齐射紫电雷梭，命中高频叠雷印。",
    levelNotes: [
      "齐射 2 枚紫电雷梭，附 1 层雷印",
      "雷梭增至 3 枚，飞行速度加快",
      "命中额外溅射周围妖影",
      "雷梭增至 4 枚，调息缩短",
      "雷印圆满：6 枚齐射，可合道《神霄御雷真诀》",
    ],
  },
  fire_furnace: {
    id: "fire_furnace",
    name: "离火丹炉",
    school: "fire",
    slot: "main",
    maxLevel: 5,
    color: "#B83B2A",
    summary: "本命朱砂丹炉向密集妖潮抛投三昧流火丹，化作业火墨池持续焚妖。",
    levelNotes: [
      "抛投 1 枚流火丹，留 3.2s 火池",
      "流火丹增至 2 枚，火池扩宽",
      "火池灼烧与直击伤害显著提升",
      "流火丹增至 3 枚，调息缩短",
      "丹炉圆满：4 枚业火池，可合道《红莲业火阵》",
    ],
  },

  // ====== 12 辅修主动神通（每派 3 项） ======
  shadow_split: {
    id: "shadow_split",
    name: "剑影分光",
    school: "sword",
    slot: "sub",
    maxLevel: 5,
    color: "#2B7A78",
    summary: "拔剑与周期析出流光剑弧，远距离切裂浊潮。",
    levelNotes: [
      "周期挥出 1 道分光剑弧",
      "剑弧增至 2 道，射程延展",
      "剑弧宽度与穿透大幅增强",
      "剑弧增至 3 道，击退加深",
      "分光圆满：4 道青白剑影连环破空",
    ],
  },
  sword_rain: {
    id: "sword_rain",
    name: "万剑归流",
    school: "sword",
    slot: "sub",
    maxLevel: 5,
    color: "#2B7A78",
    summary: "引动天际青锋如雨坠落，精准贯杀密集妖群。",
    levelNotes: [
      "每轮降下 3 道青锋剑雨",
      "剑雨增至 5 道，落点扩大",
      "穿透范围与伤害提升",
      "剑雨增至 7 道，调息缩短",
      "归流圆满：可与《吐纳归元功》合道《万剑朝宗诀》",
    ],
  },
  willow_wind: {
    id: "willow_wind",
    name: "回风拂柳剑",
    school: "sword",
    slot: "sub",
    maxLevel: 5,
    color: "#2B7A78",
    summary: "掷出往返双段切割的青墨剑轮，去回两段清扫前路。",
    levelNotes: [
      "掷出 1 道回旋柳叶剑轮",
      "剑轮增至 2 道，飞行更远",
      "回程伤害与击退显著增强",
      "剑轮半径扩大，调息缩短",
      "拂柳圆满：3 道双段回旋剑轮如风",
    ],
  },
  bagua_seal: {
    id: "bagua_seal",
    name: "八卦镇妖印",
    school: "array",
    slot: "sub",
    maxLevel: 5,
    color: "#C59B27",
    summary: "在妖群密集处落定八卦阵柱，阵纹金线连携切割并迟滞敌势。",
    levelNotes: [
      "落下 2 座阵柱，金线脉动镇压",
      "阵柱增至 3 座，形成三角阵势",
      "阵域半径与减速效果提升",
      "阵柱增至 4 座，金线伤害增强",
      "阵印圆满：5 座大阵连携，可合道《周天星斗大阵》",
    ],
  },
  twin_orbit: {
    id: "twin_orbit",
    name: "两仪旋灵阵",
    school: "array",
    slot: "sub",
    maxLevel: 5,
    color: "#C59B27",
    summary: "周身悬浮两仪金纹灵环，持续消融贴身妖雾并护持入定。",
    levelNotes: [
      "展开贴身两仪护体环",
      "灵环外扩，旋转切裂加速",
      "对减速妖魔伤害额外提升",
      "两仪灵环范围再扩，附微弱击退",
      "两仪圆满：阴阳轮转生生不息",
    ],
  },
  qimen_bind: {
    id: "qimen_bind",
    name: "奇门缩地印",
    school: "array",
    slot: "sub",
    maxLevel: 5,
    color: "#C59B27",
    summary: "在妖潮中心结出泥金奇门漩涡，聚拢周围敌群后坍缩爆裂。",
    levelNotes: [
      "展开 4.2u 聚怪阵涡，坍缩伤害",
      "阵涡引力增强，范围扩大",
      "聚怪结束追加重击与迟滞",
      "冷却缩短，阵涡扩至 5.8u",
      "奇门圆满：乾坤一缩万妖尽收",
    ],
  },
  purple_palm_thunder: {
    id: "purple_palm_thunder",
    name: "紫霄掌心雷",
    school: "thunder",
    slot: "sub",
    maxLevel: 5,
    color: "#5B4B8A",
    summary: "引动黛紫雷弧在妖群间弹跳并叠加「雷印」，蓄满引爆。",
    levelNotes: [
      "释放 3 跳雷链并挂 1 层雷印",
      "雷链跳数增至 5，冷却缩短",
      "伤害提高，引雷范围延展",
      "雷链跳数增至 7，印记持续延长",
      "掌心雷圆满：可合道《神霄御雷真诀》",
    ],
  },
  heaven_needle: {
    id: "heaven_needle",
    name: "九天引雷针",
    school: "thunder",
    slot: "sub",
    maxLevel: 5,
    color: "#5B4B8A",
    summary: "定期劈落垂直落雷至强敌头顶，借天威击破重甲与魔影。",
    levelNotes: [
      "每轮降下 1 道定向落雷",
      "落雷增至 2 道，优先瞄准精英",
      "雷击半径与震荡伤害提升",
      "落雷增至 3 道，击中必叠雷印",
      "引雷圆满：4 道九天紫雷齐鸣",
    ],
  },
  thunder_pond: {
    id: "thunder_pond",
    name: "雷池墨域",
    school: "thunder",
    slot: "sub",
    maxLevel: 5,
    color: "#5B4B8A",
    summary: "行云或停步处凝出紫电雷池，迟滞踏入墨妖并持续叠雷印。",
    levelNotes: [
      "定期凝出 1 座持续雷池",
      "雷池扩大，持续时间延长",
      "池内雷击频次与叠印加快",
      "同时可维持多座雷池连片",
      "雷池圆满：可与《虚空御风诀》合道《九霄雷狱界》",
    ],
  },
  cinnabar_talisman: {
    id: "cinnabar_talisman",
    name: "朱砂镇邪符",
    school: "fire",
    slot: "sub",
    maxLevel: 5,
    color: "#B83B2A",
    summary: "贴附墨妖朱砂符箓，延迟爆裂燃作业火并波及四周。",
    levelNotes: [
      "周期贴出 2 道朱砂符",
      "符箓增至 3 道，爆裂半径扩大",
      "灼烧持续伤害显著提高",
      "符箓增至 4 道，引爆间隔缩短",
      "符道圆满：5 道连爆，可合道《红莲业火阵》",
    ],
  },
  samadhi_ring: {
    id: "samadhi_ring",
    name: "三昧丹火环",
    school: "fire",
    slot: "sub",
    maxLevel: 5,
    color: "#B83B2A",
    summary: "定期向外荡开一圈克制沉稳的朱砂丹火涟漪，清扫近身浊气。",
    levelNotes: [
      "荡开柔和丹火波纹",
      "火环扩散更快，波及更远",
      "击中附加灼烧印记",
      "丹火双环连荡，击退增强",
      "三昧圆满：业火涤荡四方尘埃",
    ],
  },
  meteor_ember: {
    id: "meteor_ember",
    name: "流火飞星",
    school: "fire",
    slot: "sub",
    maxLevel: 5,
    color: "#B83B2A",
    summary: "天外火曜陨星斜坠砸落，爆散朱砂余烬并直接引爆贴符敌影。",
    levelNotes: [
      "每轮坠落 1 颗流火飞星",
      "飞星增至 2 颗，冲击半径扩大",
      "落点立即引爆附近朱砂镇邪符",
      "飞星增至 3 颗，灼烧加深",
      "飞星圆满：火曜连星焚尽浊潮",
    ],
  },

  // ====== 6 心法秘术 ======
  sword_heart: {
    id: "sword_heart",
    name: "剑心诀",
    school: "sword",
    slot: "passive",
    maxLevel: 5,
    color: "#2B7A78",
    summary: "止水剑意蓄积更疾，惊鸿拔剑伤害与范围全面提升。",
    levelNotes: [
      "剑意蓄积 +18%，拔剑伤害 +14%",
      "剑意蓄积 +32%，拔剑伤害 +26%",
      "剑意蓄积 +46%，拔剑伤害 +38%",
      "剑意蓄积 +60%，拔剑伤害 +52%",
      "剑心圆满：止水瞬间洞察破绽（合道前置）",
    ],
  },
  qiankun_mind: {
    id: "qiankun_mind",
    name: "乾坤定神诀",
    school: "array",
    slot: "passive",
    maxLevel: 5,
    color: "#C59B27",
    summary: "扩大止水灵域与灵气牵引范围，驻足入定时获额外减伤。",
    levelNotes: [
      "灵域与聚灵 +16%，入定减伤 +6%",
      "灵域与聚灵 +28%，入定减伤 +11%",
      "灵域与聚灵 +40%，入定减伤 +16%",
      "灵域与聚灵 +52%，入定减伤 +21%",
      "定神圆满：心若磐石（合道前置）",
    ],
  },
  thunder_scripture: {
    id: "thunder_scripture",
    name: "御雷真经",
    school: "thunder",
    slot: "passive",
    maxLevel: 5,
    color: "#5B4B8A",
    summary: "缩减全部神通调息，提升雷法伤害与借雷淬剑容错。",
    levelNotes: [
      "全神通冷却 -8%，雷伤 +14%",
      "全神通冷却 -14%，雷伤 +26%",
      "全神通冷却 -20%，雷伤 +38%",
      "全神通冷却 -26%，雷伤 +50%",
      "雷经圆满：天劫化我资粮（合道前置）",
    ],
  },
  green_gourd: {
    id: "green_gourd",
    name: "造化青囊经",
    school: "fire",
    slot: "passive",
    maxLevel: 5,
    color: "#B83B2A",
    summary: "增加道心上限，入定持续回春并提高精英掉落灵丹几率。",
    levelNotes: [
      "道心上限 +20，入定微弱回春",
      "道心上限 +40，回春增强",
      "道心上限 +60，丹火伤害 +18%",
      "道心上限 +80，精英必蕴灵丹",
      "青囊圆满：生生造化（合道前置）",
    ],
  },
  breath_harmony: {
    id: "breath_harmony",
    name: "吐纳归元功",
    school: "sword",
    slot: "passive",
    maxLevel: 5,
    color: "#2B7A78",
    summary: "吸纳灵气经验加成，惊鸿拔剑后自动返还部分剑意。",
    levelNotes: [
      "灵气经验 +15%，拔剑返 10% 剑意",
      "灵气经验 +25%，拔剑返 14% 剑意",
      "灵气经验 +35%，拔剑返 18% 剑意",
      "灵气经验 +45%，拔剑返 22% 剑意",
      "归元圆满：返 26% 剑意（合道前置）",
    ],
  },
  wind_step: {
    id: "wind_step",
    name: "虚空御风诀",
    school: "thunder",
    slot: "passive",
    maxLevel: 5,
    color: "#5B4B8A",
    summary: "身法移速与御风冲刺大幅强化，冲刺路径留下清冷风刃。",
    levelNotes: [
      "移速 +10%，冲刺冷却 -15%",
      "移速 +15%，冲刺冷却 -22%，留风刃",
      "移速 +20%，冲刺冷却 -30%，风刃增强",
      "移速 +25%，冲刺冷却 -38%",
      "御风圆满：移速 +30%（合道前置）",
    ],
  },
};

export const FUSION_RECIPES: FusionRecipe[] = [
  {
    id: "cyan_lotus_song",
    name: "青莲剑歌",
    school: "sword",
    color: "#2B7A78",
    requiredMainOrSub: "taibai_sword",
    requiredPartner: "sword_heart",
    description: "惊鸿拔剑时在原地绽开水墨青莲，旋出 12 道剑丝持续切割全场 6 秒。",
  },
  {
    id: "ten_thousand_swords",
    name: "万剑朝宗诀",
    school: "sword",
    color: "#2B7A78",
    requiredMainOrSub: "sword_rain",
    requiredPartner: "breath_harmony",
    description: "周期天降巨型水墨镇岳剑影横扫全场并回复 35% 剑意，如万剑俯首。",
  },
  {
    id: "starry_array",
    name: "周天星斗大阵",
    school: "array",
    color: "#C59B27",
    requiredMainOrSub: ["bagua_seal", "qiankun_disc"],
    requiredPartner: "qiankun_mind",
    description: "入定灵域扩展至 14u 半屏星斗大阵，阵内墨妖持续湮灭并传导 35% 死亡伤害。",
  },
  {
    id: "divine_thunder_edict",
    name: "神霄御雷真诀",
    school: "thunder",
    color: "#5B4B8A",
    requiredMainOrSub: ["purple_palm_thunder", "purple_seal"],
    requiredPartner: "thunder_scripture",
    description: "主修与雷法叠满 3 层雷印即降下水墨反色神霄天雷柱，震荡破甲。",
  },
  {
    id: "thunder_prison",
    name: "九霄雷狱界",
    school: "thunder",
    color: "#5B4B8A",
    requiredMainOrSub: "thunder_pond",
    requiredPartner: "wind_step",
    description: "行云走位与御风冲刺沿途留连锁雷狱墨痕，持续落雷爆裂清场。",
  },
  {
    id: "karma_lotus_fire",
    name: "红莲业火阵",
    school: "fire",
    color: "#B83B2A",
    requiredMainOrSub: ["cinnabar_talisman", "fire_furnace"],
    requiredPartner: "green_gourd",
    description: "被斩墨妖原地绽放朱砂火莲引燃周围浊气，形成连锁消融清潮。",
  },
];

export const ROOTS_DATA: RootDefinition[] = [
  {
    id: "sword_mind",
    name: "剑心通明",
    tag: "太白",
    color: "#2B7A78",
    baseDesc: "初始剑意蓄积与拔剑锋芒更盛。",
    perLevelDesc: "每级：剑意蓄积 +10%，<span class=\"nowrap\">拔剑伤害 +8%</span>",
    maxLevel: 5,
    costs: [0, 60, 110, 180, 260],
  },
  {
    id: "mountain_still",
    name: "不动如山",
    tag: "乾坤",
    color: "#C59B27",
    baseDesc: "入定太极灵域更广，站桩减伤稳固。",
    perLevelDesc: "每级：灵域 +8%，减伤 +5%，<span class=\"nowrap\">道心 +12</span>",
    maxLevel: 5,
    costs: [50, 80, 130, 200, 290],
  },
  {
    id: "purple_body",
    name: "紫电灵体",
    tag: "紫霄",
    color: "#5B4B8A",
    baseDesc: "身法迅疾，雷法伤害与借雷淬剑范围增强。",
    perLevelDesc: "每级：全伤 +6%，冷却 -4%，<span class=\"nowrap\">移速 +3%</span>",
    maxLevel: 5,
    costs: [50, 80, 130, 200, 290],
  },
  {
    id: "green_dao",
    name: "青囊道体",
    tag: "造化",
    color: "#B83B2A",
    baseDesc: "亲和草木灵气，拾取范围广且入定回春。",
    perLevelDesc: "每级：道心 +16，牵引 +10%，<span class=\"nowrap\">回春 +0.6</span>",
    maxLevel: 5,
    costs: [50, 80, 130, 200, 290],
  },
];

export const SUB_ART_IDS: ArtId[] = [
  "shadow_split",
  "sword_rain",
  "willow_wind",
  "bagua_seal",
  "twin_orbit",
  "qimen_bind",
  "purple_palm_thunder",
  "heaven_needle",
  "thunder_pond",
  "cinnabar_talisman",
  "samadhi_ring",
  "meteor_ember",
];

export const PASSIVE_ART_IDS: ArtId[] = [
  "sword_heart",
  "qiankun_mind",
  "thunder_scripture",
  "green_gourd",
  "breath_harmony",
  "wind_step",
];

export function getFusionRecipe(id: FusionId): FusionRecipe {
  return FUSION_RECIPES.find((r) => r.id === id) ?? FUSION_RECIPES[0];
}

export function getRootDef(id: RootId): RootDefinition {
  return ROOTS_DATA.find((r) => r.id === id) ?? ROOTS_DATA[0];
}

export function isMainArtId(id: unknown): id is ArtId {
  return typeof id === "string" && (MAIN_ART_IDS as string[]).includes(id);
}

export const RELICS_DATA: RelicDefinition[] = [
  {
    id: "jade_cleave",
    name: "惊鸿古佩",
    tag: "剑锋",
    color: "#2B7A78",
    cost: 80,
    summary: "拔剑范围 +18%，斩杀精英返还 25% 剑意。",
  },
  {
    id: "jade_stillness",
    name: "止水寒玉",
    tag: "禅心",
    color: "#C59B27",
    cost: 95,
    summary: "入定前摇缩至 0.22s，入定每秒额外回春 +1.4。",
  },
  {
    id: "jade_thunder",
    name: "雷纹龙佩",
    tag: "御雷",
    color: "#5B4B8A",
    cost: 110,
    summary: "全神通冷却 -10%，借雷淬剑附全屏震退。",
  },
  {
    id: "jade_fortune",
    name: "造化乾坤佩",
    tag: "机缘",
    color: "#B83B2A",
    cost: 125,
    summary: "开局额外召唤 1 处奇遇古碑，剑魄结算 +25%。",
  },
];

export const RELIC_IDS: RelicId[] = [
  "jade_cleave",
  "jade_stillness",
  "jade_thunder",
  "jade_fortune",
];

export function isRelicId(id: unknown): id is RelicId {
  return typeof id === "string" && (RELIC_IDS as string[]).includes(id);
}

export function getRelicDef(id: RelicId): RelicDefinition {
  return RELICS_DATA.find((r) => r.id === id) ?? RELICS_DATA[0];
}

export const ENCOUNTER_CHOICES: EncounterChoice[] = [
  {
    id: "blood_temper",
    title: "以血饲剑",
    tag: "凶险砺锋",
    description: "损 25% 当前道心（不致死），令一门未满重的已学神通直升 2 重；若尽数圆满则永久全伤 +12%。",
    hint: "破而后立 · 机缘重淬",
    color: "#B83B2A",
  },
  {
    id: "stele_rubbing",
    title: "古碑拓印",
    tag: "悟道传韵",
    description: "立即蓄满 100% 剑意，且本局全伤害永久提升 18%。",
    hint: "石上旧痕 · 剑势更盛",
    color: "#2B7A78",
  },
  {
    id: "pill_furnace",
    title: "丹鼎余温",
    tag: "温养归元",
    description: "道心上限 +35 并回复 45 道心，同时直接凝得 +30 剑魄。",
    hint: "薪尽火传 · 稳健长青",
    color: "#C59B27",
  },
];

export const MONSTER_CODEX: Array<{
  id: string;
  name: string;
  tag: string;
  color: string;
  desc: string;
}> = [
  { id: "crow", name: "墨鸦", tag: "轻灵", color: "#3d4649", desc: "成群俯冲的墨影飞鸦" },
  { id: "ink_archer", name: "灵狐妖羽", tag: "远程", color: "#6D5AA8", desc: "游走绕圈并吐息紫墨妖弹" },
  { id: "wolf", name: "影狼", tag: "迅疾", color: "#4e5658", desc: "高速合围的墨雾饿狼" },
  { id: "lunge_wolf", name: "蓄力影狼", tag: "破招", color: "#9C3F2D", desc: "红线蓄力猛扑，打断享 2x 破招" },
  { id: "bamboo_mantis", name: "翠竹刀螂", tag: "竹海", color: "#3B7A62", desc: "蛇行侧切绕身的青竹螳妖" },
  { id: "ember_imp", name: "赤焰丹童", tag: "爆燃", color: "#B83B2A", desc: "亡故原地炸开赤火灼烧周围" },
  { id: "sword_wraith", name: "断剑尸傀", tag: "剑冢", color: "#9A6234", desc: "持断剑蓄力突斩，韧性较高" },
  { id: "frost_toad", name: "玄冰妖蟾", tag: "寒潭", color: "#426E8C", desc: "跃步吐息寒冰妖弹" },
  { id: "shield_guard", name: "镇殿铜人", tag: "重盾", color: "#9B7B26", desc: "抵挡轻击 40%，拔剑与雷法破盾" },
  { id: "golem", name: "石傀", tag: "重甲", color: "#646968", desc: "厚重石岩妖魔，高抗击退" },
  { id: "banner_monk", name: "执旗妖将", tag: "鼓舞", color: "#B8502A", desc: "加速周遭妖潮 24%，斩杀回剑意" },
  { id: "elite_warden", name: "墨甲妖统", tag: "精英", color: "#7C2419", desc: "持戟重装妖统，高概率蕴灵丹" },
  { id: "shadow_clone", name: "心魔幻影", tag: "心魔", color: "#565B6E", desc: "元婴劫中幻化的围杀分身" },
];

export const MERIDIANS_DATA: MeridianDefinition[] = [
  {
    id: "meridian_heart",
    name: "玄关道心",
    tag: "气血",
    color: "#B83B2A",
    maxLevel: 8,
    costs: [35, 55, 80, 110, 145, 185, 230, 280],
    summary: "拓宽经脉气海，提升初始道心上限与局内升级道心成长。",
    perRankLabel: "每重：道心上限 +12，每2重升级额外 +1 道心",
  },
  {
    id: "meridian_edge",
    name: "太白淬锋",
    tag: "攻伐",
    color: "#2B7A78",
    maxLevel: 8,
    costs: [40, 65, 95, 130, 170, 215, 265, 320],
    summary: "千锤百炼本命剑锋，全面增强所有神通与拔剑伤害。",
    perRankLabel: "每重：全伤 +4%",
  },
  {
    id: "meridian_armor",
    name: "玄武镇体",
    tag: "护持",
    color: "#C59B27",
    maxLevel: 6,
    costs: [45, 75, 110, 155, 205, 265],
    summary: "罡气内敛护住要害，行进与入定皆享减伤与受击保护。",
    perRankLabel: "每重：常驻减伤 +4%，受击无敌 +0.03s",
  },
  {
    id: "meridian_swift",
    name: "流云行脉",
    tag: "身法",
    color: "#3B7A62",
    maxLevel: 6,
    costs: [40, 70, 105, 145, 195, 250],
    summary: "打通足底清风脉络，周旋妖潮更迅疾、施法节奏更紧凑。",
    perRankLabel: "每重：移速 +3%，神通冷却 -2.5%",
  },
  {
    id: "meridian_spring",
    name: "青囊灵泉",
    tag: "生息",
    color: "#4E8B5F",
    maxLevel: 6,
    costs: [35, 60, 90, 130, 175, 225],
    summary: "生机绵延不绝，走位持续微回春并强化蕴灵丹回复。",
    perRankLabel: "每重：常驻回春 +0.35/s，丹药回复 +8%",
  },
  {
    id: "meridian_sea",
    name: "紫府识海",
    tag: "悟道",
    color: "#5B4B8A",
    maxLevel: 6,
    costs: [35, 60, 90, 130, 175, 225],
    summary: "扩大神识灵觉，加快经验、灵气牵引与剑意蓄积。",
    perRankLabel: "每重：经验 +5%，牵引 +8%，剑意蓄积 +5%",
  },
  {
    id: "meridian_reroll",
    name: "逆天改命",
    tag: "气运",
    color: "#9B6D1F",
    maxLevel: 4,
    costs: [50, 95, 155, 230],
    summary: "突破选法时可重掷天机（快捷键 R），更易凑成合道演化。",
    perRankLabel: "每重：每局重掷次数 +1",
  },
  {
    id: "meridian_nirvana",
    name: "涅槃护心",
    tag: "绝处",
    color: "#8E2920",
    maxLevel: 2,
    costs: [120, 280],
    summary: "道心将碎时护住一点真灵，震退群妖、清弹并满蓄剑意再战。",
    perRankLabel: "每重：每局起死回生 +1（恢复 45% 道心）",
  },
];

export const MERIDIAN_IDS: MeridianId[] = MERIDIANS_DATA.map((m) => m.id);

export const MAX_TOTAL_MERIDIAN_RANKS = MERIDIANS_DATA.reduce((sum, m) => sum + m.maxLevel, 0);

export function createDefaultMeridians(): Record<MeridianId, number> {
  return {
    meridian_heart: 0,
    meridian_edge: 0,
    meridian_armor: 0,
    meridian_swift: 0,
    meridian_spring: 0,
    meridian_sea: 0,
    meridian_reroll: 0,
    meridian_nirvana: 0,
  };
}

export function getMeridianDef(id: MeridianId): MeridianDefinition {
  return MERIDIANS_DATA.find((m) => m.id === id) ?? MERIDIANS_DATA[0];
}

export function computeCultivationBonuses(levels?: Partial<Record<MeridianId, number>>): CultivationBonuses {
  const heart = Math.max(0, Math.min(8, Math.floor(Number(levels?.meridian_heart ?? 0) || 0)));
  const edge = Math.max(0, Math.min(8, Math.floor(Number(levels?.meridian_edge ?? 0) || 0)));
  const armor = Math.max(0, Math.min(6, Math.floor(Number(levels?.meridian_armor ?? 0) || 0)));
  const swift = Math.max(0, Math.min(6, Math.floor(Number(levels?.meridian_swift ?? 0) || 0)));
  const spring = Math.max(0, Math.min(6, Math.floor(Number(levels?.meridian_spring ?? 0) || 0)));
  const sea = Math.max(0, Math.min(6, Math.floor(Number(levels?.meridian_sea ?? 0) || 0)));
  const reroll = Math.max(0, Math.min(4, Math.floor(Number(levels?.meridian_reroll ?? 0) || 0)));
  const nirvana = Math.max(0, Math.min(2, Math.floor(Number(levels?.meridian_nirvana ?? 0) || 0)));
  const totalRanks = heart + edge + armor + swift + spring + sea + reroll + nirvana;
  let realmTitle = "凡胎初成";
  if (totalRanks >= MAX_TOTAL_MERIDIAN_RANKS) realmTitle = "太上仙体";
  else if (totalRanks >= 34) realmTitle = "混元道躯";
  else if (totalRanks >= 22) realmTitle = "金身无垢";
  else if (totalRanks >= 12) realmTitle = "玉骨先天";
  else if (totalRanks >= 5) realmTitle = "百脉俱通";

  return {
    totalRanks,
    maxTotalRanks: MAX_TOTAL_MERIDIAN_RANKS,
    realmTitle,
    bonusMaxHp: heart * 12,
    hpPerLevel: 3 + Math.floor(heart * 0.5),
    damageBonus: edge * 0.04,
    baseDamageReduction: armor * 0.04,
    bonusInvulnSec: armor * 0.03,
    moveSpeedBonus: swift * 0.03,
    cooldownCut: swift * 0.025,
    passiveRegenPerSec: spring * 0.35,
    pillHealMult: 1 + spring * 0.08,
    xpBonus: sea * 0.05,
    magnetMult: 1 + sea * 0.08,
    intentRateBonus: sea * 0.05,
    rerollsPerRun: reroll,
    revivesPerRun: nirvana,
  };
}

export const IMMORTAL_FORM_NAMES: Record<ImmortalFormTier, string> = {
  0: "素衣剑客",
  1: "青玉流风",
  2: "金丹法环",
  3: "元婴羽化",
  4: "化神谪仙",
};

export function computeImmortalForm(params: {
  level: number;
  realmId: RealmId;
  fusionCount: number;
  cultivationRanks: number;
  isMenu: boolean;
}): { tier: ImmortalFormTier; name: string } {
  const { level, realmId, fusionCount, cultivationRanks, isMenu } = params;
  if (isMenu) {
    const menuTier: ImmortalFormTier =
      cultivationRanks >= 42
        ? 4
        : cultivationRanks >= 30
          ? 3
          : cultivationRanks >= 18
            ? 2
            : cultivationRanks >= 8
              ? 1
              : 0;
    return { tier: menuTier, name: IMMORTAL_FORM_NAMES[menuTier] };
  }
  const cultFloor = cultivationRanks >= 34 ? 2 : cultivationRanks >= 12 ? 1 : 0;
  const lvTier = level >= 14 ? 4 : level >= 10 ? 3 : level >= 6 ? 2 : level >= 3 ? 1 : 0;
  const realmTier =
    realmId === "ascension"
      ? 4
      : realmId === "nascent"
        ? 3
        : realmId === "core"
          ? 2
          : realmId === "foundation"
            ? 1
            : 0;
  const fusionTier =
    fusionCount >= 2 || (fusionCount >= 1 && level >= 11) ? 4 : fusionCount >= 1 ? 3 : 0;
  const tier = Math.min(4, Math.max(cultFloor, lvTier, realmTier, fusionTier)) as ImmortalFormTier;
  return { tier, name: IMMORTAL_FORM_NAMES[tier] };
}
