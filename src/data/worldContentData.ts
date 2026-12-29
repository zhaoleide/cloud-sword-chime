import type {
  CameraPitchMode,
  QuestDefinition,
  SceneryKey,
  SecretRealmId,
  SecretThemeOverride,
  StageId,
  TownNpcDef,
} from "../types";

export interface CameraPitchPreset {
  id: CameraPitchMode;
  label: string;
  short: string;
  degLabel: string;
  offsetY: number;
  offsetZ: number;
  lookY: number;
  lookZ: number;
  bossY: number;
  bossZ: number;
  fov: number;
}

export const CAMERA_PITCH_ORDER: CameraPitchMode[] = ["scroll", "diablo", "tactical"];

export const CAMERA_PITCH_PRESETS: Record<CameraPitchMode, CameraPitchPreset> = {
  scroll: {
    id: "scroll",
    label: "国画近景",
    short: "国画 27°",
    degLabel: "27°",
    offsetY: 15.8,
    offsetZ: 23.2,
    lookY: 1.3,
    lookZ: -5.2,
    bossY: 25.0,
    bossZ: 35.5,
    fov: 46,
  },
  diablo: {
    id: "diablo",
    label: "暗黑标准",
    short: "暗黑 42°",
    degLabel: "42°",
    offsetY: 23.5,
    offsetZ: 23.0,
    lookY: 1.0,
    lookZ: -2.4,
    bossY: 31.5,
    bossZ: 31.0,
    fov: 47,
  },
  tactical: {
    id: "tactical",
    label: "高空割草",
    short: "割草 55°",
    degLabel: "55°",
    offsetY: 32.5,
    offsetZ: 20.5,
    lookY: 0.7,
    lookZ: -1.0,
    bossY: 40.0,
    bossZ: 25.5,
    fov: 49,
  },
};

export const TOWN_RADIUS = 185;
export const TOWN_PORTAL_POS = { x: 0, z: -25.5 };

export const TOWN_NPCS: TownNpcDef[] = [
  {
    id: "elder_xuanji",
    name: "玄机长老",
    title: "主线引路",
    x: -3.2,
    z: -13.5,
    color: "#2B7A78",
    robeTint: "#DCEEEB",
    spriteTier: 4,
    greeting: [
      "云深仙镇迎来新弟子，山门外浊气渐起，仙凡之路正待你以手中青锋踏开。",
      "可先在镇中寻欧冶大师炼器、往清微守阁人处参悟神通，准备妥当后踏入北面山门传送阵出征。",
    ],
  },
  {
    id: "smith_ouye",
    name: "欧冶大师",
    title: "神兵炼器",
    x: -17,
    z: -2,
    color: "#C86428",
    robeTint: "#F3D3B8",
    spriteTier: 2,
    caveTab: "equipment",
    actionLabel: "打开炼器炉 · 装备强化",
    greeting: [
      "好剑需百炼，槽位强化永久继承——换上新神兵亦不折损一丝火候！",
      "行囊里若积攒了凡品或灵器，顺手丢入炉中化作灵石与玄铁吧。",
    ],
  },
  {
    id: "keeper_qingwei",
    name: "清微守阁人",
    title: "藏经阁",
    x: 17,
    z: -2,
    color: "#3B7BA8",
    robeTint: "#D4E8F5",
    spriteTier: 3,
    caveTab: "skills",
    actionLabel: "进入藏经阁 · 参悟神通",
    greeting: [
      "阁内藏四系主修、十二辅修与六门心法，若配对神通皆臻满重，便会自动演化合道绝学！",
      "升级所得悟道点切莫吝啬，早日修成合道方能在魔渊与神界立稳脚跟。",
    ],
  },
  {
    id: "alchemist_qinglian",
    name: "青莲丹仙",
    title: "丹道法宝",
    x: -14.5,
    z: 11.5,
    color: "#2C9688",
    robeTint: "#D3F0E6",
    spriteTier: 1,
    caveTab: "treasures",
    actionLabel: "开启法宝阁 · 本命升星",
    greeting: [
      "本命法宝不仅暗藏被动神效，局内按 E / Q 更可随时祭出震世威能。",
      "若在秘境与主线拾得破境丹，也可于洞府界面服丹或登渡劫台破境飞升。",
    ],
  },
  {
    id: "envoy_tianshu",
    name: "天枢接引使",
    title: "山门传送",
    x: 5.2,
    z: -23.5,
    color: "#D9A82C",
    robeTint: "#F7E9B8",
    spriteTier: 3,
    caveTab: "secret_realms",
    actionLabel: "开启秘境星盘 · 刷宝练级",
    greeting: [
      "北面这座太极传送阵直通四界十二章主线与五大试炼秘境（1–10 层）。",
      "若战力尚欠火候，不妨先赴「万妖血池」极速练级，或入「古剑藏宝窟」寻几件光柱仙器！",
    ],
  },
];

export const MAIN_QUESTS: QuestDefinition[] = [
  {
    id: "q01_mortal_oath",
    index: 1,
    title: "初入山门 · 试锋破厄",
    summary: "踏入终南古观，击碎沿途 3 处灵瓮并在地图内开启 1 口古宝箱。",
    recLevel: 1,
    targetMode: "campaign",
    targetStage: "terrace",
    introDialogue: [
      "你既执铁剑登门，便算我云深仙镇弟子了。终南古观外已有浊气侵蚀，山道旁散落着前人遗留的炼丹瓮与古宝箱。",
      "先去古观击碎 3 处灵瓮（挥剑或冲刺皆可）、寻得 1 口古宝箱，练熟身法与寻宝门道，再回镇向老夫复命！",
    ],
    completeDialogue: [
      "干得利落！灵瓮之中常藏回春丹与灵石，支路宝箱更是极易开出高品法器，切记多登高台寻宝。",
      "此番赐你一批灵石与玄铁，下一步便直面终南龙脉里的太古浊龙吧！",
    ],
    objectives: [
      { id: "break_3", type: "break_props", label: "击碎灵瓮/古剑匣", target: 3 },
      { id: "chest_1", type: "open_chests", label: "开启探索古宝箱", target: 1 },
    ],
    rewards: { stones: 180, iron: 25, pills: 1, dao: 1, equipRarity: "treasure" },
  },
  {
    id: "q02_terrace_dragon",
    index: 2,
    title: "终南除妖 · 斩破浊龙",
    summary: "通关主线第 1 章「终南古观」，讨伐太古浊龙并领取紫金吞天葫。",
    recLevel: 1,
    targetMode: "campaign",
    targetStage: "terrace",
    introDialogue: [
      "古观深处的浊气根源正是盘踞龙脉百年的「太古浊龙」。你可顺着石道登上北面Boss祭坛敲钟引敌，亦可讨伐攒满进度将其唤出。",
      "若在战局中感到吃力，随时按 P 暂停下调难度，或前往「万妖血池」秘境刷级再来！",
    ],
    completeDialogue: [
      "好一剑破长空！太古浊龙既伏，凡间界第二章「听雨竹海」已为你敞开。",
      "带着这笔修为资源，去欧冶大师处淬炼一番装备吧。",
    ],
    objectives: [
      { id: "clear_terrace", type: "clear_stage", stageId: "terrace", label: "通关第 1 章 · 终南古观", target: 1 },
    ],
    rewards: { stones: 240, iron: 36, pills: 1, dao: 1, essence: 2 },
  },
  {
    id: "q03_forge_and_realm",
    index: 3,
    title: "淬炼兵刃 · 引气破凡",
    summary: "在炼器炉强化任意装备槽位 1 次，并突破至「炼气境」。",
    recLevel: 5,
    targetMode: "town",
    introDialogue: [
      "凡铁终难斩尽天下妖魔。去西侧寻欧冶大师强化一次装备槽位，再将修为升至 Lv.5 渡劫或服丹突破至「炼气境」。",
      "破境不仅能大幅提升攻击道心与等级上限，还会令你的仙姿法相逐步蜕变！",
    ],
    completeDialogue: [
      "气息凝练，初脱凡胎！如今你已正式踏入修仙门庭，可前往竹海一探灵韵。",
    ],
    objectives: [
      { id: "enh_1", type: "enhance_any", label: "强化任意装备槽位", target: 1 },
      { id: "realm_1", type: "reach_realm", realmIndex: 1, label: "境界突破至「炼气境」", target: 1 },
    ],
    rewards: { stones: 280, iron: 40, pills: 2, dao: 2 },
  },
  {
    id: "q04_secret_blood_pool",
    index: 4,
    title: "秘境历练 · 万妖血池",
    summary: "前往试炼秘境「万妖血池」历练 1 次（随时可点击「满载归山」结算）。",
    recLevel: 6,
    targetMode: "secret_realm",
    targetSecretRealm: "beast_blood_pool",
    introDialogue: [
      "北面传送阵旁的天枢接引使开启了五大试炼秘境。「万妖血池」妖潮翻涌，最宜极速练级刷宝。",
      "入秘境斩杀些许妖魔后，点击右上角「满载归山」即可全数带回战利品并完成此行试炼。",
    ],
    completeDialogue: [
      "秘境刷宝果然痛快！日后每遇瓶颈，皆可随心挑选对应秘境与层级。",
    ],
    objectives: [
      { id: "sr_1", type: "secret_realm_run", label: "完成 1 次试炼秘境历练", target: 1 },
    ],
    rewards: { stones: 320, iron: 50, pills: 2, dao: 1, essence: 2, equipRarity: "epic" },
  },
  {
    id: "q05_bamboo_spirit",
    index: 5,
    title: "竹海听风 · 问剑青竹",
    summary: "通关主线第 2 章「听雨竹海」，击败青竹剑灵。",
    recLevel: 6,
    targetMode: "campaign",
    targetStage: "bamboo",
    introDialogue: [
      "听雨竹海溪水清幽，却盘踞着千年灵韵所化的青竹剑灵。林间曲径藏有宝箱与游走风涡，善用地形绕行接敌。",
    ],
    completeDialogue: [
      "剑风清朗，道基已稳！下一步便是前往凡间界最凶险的残阳剑冢。",
    ],
    objectives: [
      { id: "clear_bamboo", type: "clear_stage", stageId: "bamboo", label: "通关第 2 章 · 听雨竹海", target: 1 },
    ],
    rewards: { stones: 360, iron: 60, pills: 2, dao: 1 },
  },
  {
    id: "q06_sword_tomb",
    index: 6,
    title: "剑冢砺锋 · 筑基破关",
    summary: "通关第 3 章「残阳剑冢」并突破至「筑基境」，解锁青玉流风法相。",
    recLevel: 13,
    targetMode: "campaign",
    targetStage: "sword_tomb",
    introDialogue: [
      "残阳剑冢埋葬着万古剑修遗兵，镇守其中的万古剑魔霸道无比。斩破剑魔后，便可借机凝聚筑基道台，踏破凡间界障！",
    ],
    completeDialogue: [
      "道基铸成，青玉流风护体！魔渊界障已裂，接下来将面对真正惨烈的魔域征途。",
    ],
    objectives: [
      { id: "clear_tomb", type: "clear_stage", stageId: "sword_tomb", label: "通关第 3 章 · 残阳剑冢", target: 1 },
      { id: "realm_2", type: "reach_realm", realmIndex: 2, label: "突破至「筑基境」", target: 1 },
    ],
    rewards: { stones: 480, iron: 80, pills: 3, dao: 2, essence: 3, equipRarity: "epic" },
  },
  {
    id: "q07_lava_hell",
    index: 7,
    title: "初入魔渊 · 熔狱寻火",
    summary: "通关第 4 章「熔狱焚谷」，在黑曜熔脉中开启 2 口古宝箱。",
    recLevel: 22,
    targetMode: "campaign",
    targetStage: "lava_hell",
    introDialogue: [
      "魔渊第一重乃熔狱焚谷，地火灼烧妖潮亦能增幅你的剑势。记得探索东、西高台上的宝箱，多备些仙器再战焚天魔龙！",
    ],
    completeDialogue: [
      "浴火重生，胆气过人！血海与葬渊的妖魔亦已感知到你的剑鸣。",
    ],
    objectives: [
      { id: "clear_lava", type: "clear_stage", stageId: "lava_hell", label: "通关第 4 章 · 熔狱焚谷", target: 1 },
      { id: "chest_2", type: "open_chests", label: "累计开启古宝箱", target: 2 },
    ],
    rewards: { stones: 620, iron: 100, pills: 3, dao: 2, essence: 3 },
  },
  {
    id: "q08_blood_sea",
    index: 8,
    title: "血海修罗 · 金丹成道",
    summary: "通关第 5 章「幽冥血海」并晋升「金丹境」。",
    recLevel: 31,
    targetMode: "campaign",
    targetStage: "blood_sea",
    introDialogue: [
      "幽冥血海白骨为桥，血浪奔涌。利用血煞魔泉的冷却缩减，在骨桥窄口阻击血海修罗王吧！",
    ],
    completeDialogue: [
      "紫府金丹照彻长夜，脑后法环初现，魔渊深处已再难束缚你。",
    ],
    objectives: [
      { id: "clear_blood", type: "clear_stage", stageId: "blood_sea", label: "通关第 5 章 · 幽冥血海", target: 1 },
      { id: "realm_3", type: "reach_realm", realmIndex: 3, label: "突破至「金丹境」", target: 1 },
    ],
    rewards: { stones: 820, iron: 130, pills: 4, dao: 2, equipRarity: "immortal" },
  },
  {
    id: "q09_demon_abyss",
    index: 9,
    title: "葬渊斩念 · 飞升仙灵",
    summary: "通关第 6 章「万魔葬渊」，击败执念魔尊。",
    recLevel: 40,
    targetMode: "campaign",
    targetStage: "demon_abyss",
    introDialogue: [
      "执念魔尊盘踞魔渊尽头，唯有净化蚀心魔碑、一剑斩断心魔执念，方得打通飞升仙灵界的通道。",
    ],
    completeDialogue: [
      "三界皆惊！你已踏破魔渊，前方是白玉碧波的仙灵界！",
    ],
    objectives: [
      { id: "clear_abyss", type: "clear_stage", stageId: "demon_abyss", label: "通关第 6 章 · 万魔葬渊", target: 1 },
    ],
    rewards: { stones: 1050, iron: 170, pills: 4, dao: 2, essence: 4 },
  },
  {
    id: "q10_immortal_realms",
    index: 10,
    title: "仙灵问心 · 化神羽化",
    summary: "通关第 7–8 章（寒潭九霄 & 瑶池莲境），踏入「化神境」。",
    recLevel: 55,
    targetMode: "campaign",
    targetStage: "frost_abyss",
    introDialogue: [
      "仙灵界清寒灵秀，寒潭玄冥冰蛟与瑶池青莲仙灵皆是检验剑心的绝佳对手。祝你早日化神羽化！",
    ],
    completeDialogue: [
      "仙姿羽化，神识覆盖万里！凌霄天门已近在咫尺。",
    ],
    objectives: [
      { id: "clear_frost", type: "clear_stage", stageId: "frost_abyss", label: "通关第 7 章 · 寒潭九霄", target: 1 },
      { id: "clear_lotus", type: "clear_stage", stageId: "jade_lotus", label: "通关第 8 章 · 瑶池莲境", target: 1 },
      { id: "realm_5", type: "reach_realm", realmIndex: 5, label: "突破至「化神境」", target: 1 },
    ],
    rewards: { stones: 1600, iron: 240, pills: 6, dao: 3, essence: 5, equipRarity: "immortal" },
  },
  {
    id: "q11_rosy_and_star",
    index: 11,
    title: "叩开天门 · 踏星问神",
    summary: "通关第 9 章「流霞仙阙」与第 10 章「星陨天阙」，击破凌霄天关。",
    recLevel: 72,
    targetMode: "campaign",
    targetStage: "rosy_palace",
    introDialogue: [
      "流霞仙阙之上便是太虚神界。击溃金甲神将、夺取东皇古钟，再踏悬空星盘迎战星辰龙神！",
    ],
    completeDialogue: [
      "天门轰鸣，神榜留名！太虚神界绝巅只剩雷罚神庭与太初鸿蒙。",
    ],
    objectives: [
      { id: "clear_palace", type: "clear_stage", stageId: "rosy_palace", label: "通关第 9 章 · 流霞仙阙", target: 1 },
      { id: "clear_star", type: "clear_stage", stageId: "star_altar", label: "通关第 10 章 · 星陨天阙", target: 1 },
    ],
    rewards: { stones: 2400, iron: 360, pills: 8, dao: 3, essence: 6, equipRarity: "divine" },
  },
  {
    id: "q12_primordial_god",
    index: 12,
    title: "太初封神 · 鸿蒙至尊",
    summary: "通关第 11 章「雷罚神庭」与终章第 12 章「太初鸿蒙」，登临鸿蒙神尊！",
    recLevel: 92,
    targetMode: "campaign",
    targetStage: "primordial_chaos",
    introDialogue: [
      "昔日布衣凡胎少年，今已立于诸天之上。横挑雷罚神君，直入太初鸿蒙斩破太古神尊，成就千古封神传说！",
    ],
    completeDialogue: [
      "万界俯首，鸿蒙归心！你已圆满完成《云深剑鸣》全部封神主线，往后仍可征战神罚炼狱与无尽秘境！",
    ],
    objectives: [
      { id: "clear_thunder", type: "clear_stage", stageId: "thunder_court", label: "通关第 11 章 · 雷罚神庭", target: 1 },
      { id: "clear_chaos", type: "clear_stage", stageId: "primordial_chaos", label: "通关第 12 章 · 太初鸿蒙", target: 1 },
    ],
    rewards: { stones: 5000, iron: 800, pills: 12, dao: 5, essence: 10, equipRarity: "divine" },
  },
];

export const STAGE_SECONDARY_SCENERY: Record<StageId, SceneryKey> = {
  terrace: "jade_palace",
  bamboo: "lotus_pavilion",
  sword_tomb: "pine",
  lava_hell: "demon_monolith",
  blood_sea: "lava_spire",
  demon_abyss: "bone_banner",
  frost_abyss: "star_pillar",
  jade_lotus: "bamboo",
  rosy_palace: "lotus_pavilion",
  star_altar: "jade_palace",
  thunder_court: "chaos_sword",
  primordial_chaos: "star_pillar",
};

export const STAGE_REGION_NAMES: Record<StageId, string[]> = {
  terrace: ["终南山门", "北极前锋台", "北极太极殿", "西麓松坪大营", "东崖观星台", "西北云壑秘洞", "东北沧溟栈道", "西南古渡村落", "南海望海门"],
  bamboo: ["听雨溪口", "翠影前锋台", "青竹剑庐", "翠影刀林", "清风荷轩", "幽篁听瀑谷", "碧浪观竹栈", "烟雨渔家村", "竹海望南门"],
  sword_tomb: ["残阳碑道", "剑冢前锋台", "万古剑魔坛", "西渊冢谷", "东壁藏剑台", "古刃埋锋洞", "赤霞断剑栈", "残碑守冢村", "荒海试锋门"],
  lava_hell: ["黑曜裂口", "炎谷前锋台", "焚天龙巢", "西脉炎窟", "东岭赤炉", "地火熔洞", "赤焰观海栈", "黑曜锻铁村", "烬海望南门"],
  blood_sea: ["白骨渡口", "修罗前锋台", "血海魔殿", "血煞西垒", "修罗东阁", "幽泉血窟", "血浪断魂栈", "枯骨渡头村", "冥海归墟门"],
  demon_abyss: ["葬渊石径", "幽磷前锋台", "执念魔坛", "幽磷西台", "残魂东墟", "万魔藏经洞", "紫雾观渊栈", "鬼灯古寨", "寒渊南天门"],
  frost_abyss: ["寒镜南岸", "冰渊前锋台", "玄冥冰宫", "霜晶西湾", "玉莲东洲", "玄冰灵泉洞", "浮冰观海栈", "冰原雪庐", "极北望冰门"],
  jade_lotus: ["九曲荷门", "碧波前锋台", "瑶池仙殿", "碧波西轩", "琼华东亭", "丹云玉洞", "九曲听涛栈", "青莲仙舍", "碧海飞霞门"],
  rosy_palace: ["流霞天阶", "绛云前锋台", "凌霄主殿", "绛云西阙", "金乌东廊", "赤霞悟道洞", "云海天桥栈", "仙鹤栖云村", "南天玉阙门"],
  star_altar: ["星河引道", "紫微前锋台", "紫微星坛", "白虎西宿", "青龙东宿", "天枢秘星洞", "银河观星栈", "星宿古村", "南斗归海门"],
  thunder_court: ["天宪南门", "震雷前锋台", "紫金雷殿", "震雷西柱", "神霄东台", "紫霄引雷洞", "怒海雷音栈", "雷部戍营", "天罚望海门"],
  primordial_chaos: ["太初古径", "鸿蒙前锋台", "鸿蒙神座", "太阴西境", "太阳东境", "混沌源洞", "沧溟星海栈", "古神遗民村", "太虚归元门"],
};

export const STAGE_CAVE_NAMES: Record<StageId, [string, string, string]> = {
  terrace: ["云壑古修洞", "西崖藏剑洞", "东壁灵泉洞"],
  bamboo: ["幽篁灵源洞", "青锋竹隐洞", "听雨药泉洞"],
  sword_tomb: ["万刃葬锋洞", "太古剑冢洞", "赤阳洗剑洞"],
  lava_hell: ["炎脉地火洞", "赤铁锻心洞", "黑曜灵泉洞"],
  blood_sea: ["血煞藏宝洞", "白骨古剑洞", "赤泉还魂洞"],
  demon_abyss: ["魔碑秘藏洞", "幽魂试剑洞", "冥渊灵井洞"],
  frost_abyss: ["玄冰玉髓洞", "寒剑封印洞", "冰魄温泉洞"],
  jade_lotus: ["瑶池仙酿洞", "青莲剑意洞", "长生玉泉洞"],
  rosy_palace: ["朝霞秘府洞", "凌霄古剑洞", "绛云丹泉洞"],
  star_altar: ["紫微星藏洞", "北斗剑冢洞", "银河灵源洞"],
  thunder_court: ["紫霄雷藏洞", "天劫剑府洞", "神霄淬体洞"],
  primordial_chaos: ["太初鸿蒙洞", "开天古剑洞", "造化圣泉洞"],
};

export const SECRET_REALM_THEMES: Record<SecretRealmId, SecretThemeOverride> = {
  beast_blood_pool: {
    name: "万妖血池",
    sceneryKey: "bone_banner",
    secondaryScenery: "bamboo",
    weatherStyle: "crimson_rain",
    groundStyle: 4,
    rimStyle: 0,
    layoutMode: "bridge_corridor",
    tintGround: "#472129",
    tintSecondary: "#B32B3A",
    tintAccent: "#6E3539",
    tintFog: "#2B1318",
    tintSky: "#1F0A0F",
    tintHorizon: "#5D202A",
    tintCloudA: "#4B1B24",
    tintCloudB: "#220B10",
    dustColor: "#FF636B",
    baseDarkness: 0.72,
    archAccentColor: "#D94C42",
  },
  sword_vault: {
    name: "古剑藏宝窟",
    sceneryKey: "swords",
    secondaryScenery: "star_pillar",
    weatherStyle: "rising_embers",
    groundStyle: 2,
    rimStyle: 1,
    layoutMode: "rift_flanks",
    tintGround: "#362B1D",
    tintSecondary: "#F0BE4D",
    tintAccent: "#8E6B32",
    tintFog: "#292014",
    tintSky: "#19120A",
    tintHorizon: "#634A22",
    tintCloudA: "#4A371A",
    tintCloudB: "#24190C",
    dustColor: "#FFD970",
    baseDarkness: 0.66,
    archAccentColor: "#F2C44D",
  },
  thunder_forge: {
    name: "紫霄雷池",
    sceneryKey: "thunder_halberd",
    secondaryScenery: "demon_monolith",
    weatherStyle: "divine_lightning",
    groundStyle: 10,
    rimStyle: 2,
    layoutMode: "cross_avenue",
    tintGround: "#25203E",
    tintSecondary: "#A87CFF",
    tintAccent: "#56458A",
    tintFog: "#1A1530",
    tintSky: "#0D0920",
    tintHorizon: "#382C62",
    tintCloudA: "#312656",
    tintCloudB: "#141028",
    dustColor: "#D3ADFF",
    baseDarkness: 0.78,
    archAccentColor: "#B88FFF",
  },
  jade_alchemy: {
    name: "瑶池丹境",
    sceneryKey: "lotus_pavilion",
    secondaryScenery: "jade_palace",
    weatherStyle: "lotus_petals",
    groundStyle: 7,
    rimStyle: 2,
    layoutMode: "nine_palace",
    tintGround: "#74B8AC",
    tintSecondary: "#F6EFE0",
    tintAccent: "#2A7A6F",
    tintFog: "#B1DDD5",
    tintSky: "#5CA399",
    tintHorizon: "#D4EDE7",
    tintCloudA: "#D6EFE9",
    tintCloudB: "#8CC4BA",
    dustColor: "#FCE28A",
    baseDarkness: 0.0,
    archAccentColor: "#E0B44A",
  },
  chaos_abyss: {
    name: "太虚无尽渊",
    sceneryKey: "chaos_sword",
    secondaryScenery: "star_pillar",
    weatherStyle: "starlight_rain",
    groundStyle: 11,
    rimStyle: 3,
    layoutMode: "cross_avenue",
    tintGround: "#1D243E",
    tintSecondary: "#F0C858",
    tintAccent: "#5268A6",
    tintFog: "#111629",
    tintSky: "#080B18",
    tintHorizon: "#2A3660",
    tintCloudA: "#222E52",
    tintCloudB: "#0E1324",
    dustColor: "#FFE694",
    baseDarkness: 0.84,
    archAccentColor: "#F2CD60",
  },
};

export function getQuestById(id: string | null): QuestDefinition | null {
  if (!id) return null;
  return MAIN_QUESTS.find((q) => q.id === id) ?? null;
}

export function getNextQuestId(currentId: string): string | null {
  const idx = MAIN_QUESTS.findIndex((q) => q.id === currentId);
  if (idx < 0 || idx >= MAIN_QUESTS.length - 1) return null;
  return MAIN_QUESTS[idx + 1].id;
}
