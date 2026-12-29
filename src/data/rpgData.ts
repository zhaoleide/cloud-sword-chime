import { computeCultivationBonuses, ROOTS_DATA } from "./artsData";
import type {
  ArtId,
  AutoSalvageRarity,
  BossKind,
  DifficultyId,
  EquipAffixType,
  EquipRarity,
  EquipSlot,
  EquipmentAffix,
  EquipmentItem,
  ImmortalFormTier,
  SaveData,
  SchoolId,
  SecretRealmId,
  StageId,
  TreasureId,
} from "../types";

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  short: string;
  color: string;
  desc: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySpdMult: number;
  xpMult: number;
  dropRateMult: number;
  rarityBonus: number;
  extraRegen: number;
}

export const DIFFICULTY_IDS: DifficultyId[] = [
  "story",
  "normal",
  "hard",
  "nightmare",
  "divine_hell",
];

export const DIFFICULTIES_DATA: Record<DifficultyId, DifficultyDef> = {
  story: {
    id: "story",
    name: "凡尘·轻松",
    short: "轻松",
    color: "#3B8F6A",
    desc: "妖势柔缓，道心自愈丰沛，适合悠游体验封神剧情。",
    enemyHpMult: 0.65,
    enemyDmgMult: 0.55,
    enemySpdMult: 0.94,
    xpMult: 1.0,
    dropRateMult: 1.0,
    rarityBonus: 0,
    extraRegen: 2.5,
  },
  normal: {
    id: "normal",
    name: "问道·标准",
    short: "标准",
    color: "#2B7A78",
    desc: "张弛有度，推荐初入修仙界历练与秘境刷级。",
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    enemySpdMult: 1.0,
    xpMult: 1.15,
    dropRateMult: 1.15,
    rarityBonus: 0.08,
    extraRegen: 0.5,
  },
  hard: {
    id: "hard",
    name: "历劫·困难",
    short: "困难",
    color: "#C59B27",
    desc: "妖潮凶悍，灵气与装备爆率明显提升。",
    enemyHpMult: 1.45,
    enemyDmgMult: 1.3,
    enemySpdMult: 1.05,
    xpMult: 1.45,
    dropRateMult: 1.4,
    rarityBonus: 0.22,
    extraRegen: 0,
  },
  nightmare: {
    id: "nightmare",
    name: "修罗·极难",
    short: "修罗",
    color: "#B83B2A",
    desc: "九死一生，极易孕育仙器与高品功法玉简。",
    enemyHpMult: 2.1,
    enemyDmgMult: 1.65,
    enemySpdMult: 1.1,
    xpMult: 1.85,
    dropRateMult: 1.75,
    rarityBonus: 0.45,
    extraRegen: 0,
  },
  divine_hell: {
    id: "divine_hell",
    name: "神罚·炼狱",
    short: "神罚",
    color: "#7E3AF2",
    desc: "天道降罚，妖王威能滔天，鸿蒙神器最佳产地。",
    enemyHpMult: 3.2,
    enemyDmgMult: 2.15,
    enemySpdMult: 1.15,
    xpMult: 2.5,
    dropRateMult: 2.3,
    rarityBonus: 0.85,
    extraRegen: 0,
  },
};

export interface RpgRealmDef {
  index: number;
  name: string;
  tag: string;
  color: string;
  levelCap: number;
  formTier: ImmortalFormTier;
  hp: number;
  atk: number;
  def: number;
  pillCost: number;
  tribBoss: BossKind;
  tribBossName: string;
  tribStage: StageId;
  desc: string;
}

export const RPG_REALMS_DATA: RpgRealmDef[] = [
  {
    index: 0,
    name: "凡胎境",
    tag: "初心",
    color: "#606B6C",
    levelCap: 5,
    formTier: 0,
    hp: 0,
    atk: 0,
    def: 0,
    pillCost: 0,
    tribBoss: "heart_sword",
    tribBossName: "引气心魔",
    tribStage: "terrace",
    desc: "布衣铁剑初入道途，引灵气入体即可踏破凡胎。",
  },
  {
    index: 1,
    name: "炼气境",
    tag: "引气",
    color: "#2E7D5E",
    levelCap: 12,
    formTier: 0,
    hp: 65,
    atk: 10,
    def: 6,
    pillCost: 1,
    tribBoss: "heart_sword",
    tribBossName: "心魔剑影",
    tribStage: "terrace",
    desc: "吐纳天地清气，御使本命青锋初窥剑道门径。",
  },
  {
    index: 2,
    name: "筑基境",
    tag: "铸基",
    color: "#2B7A78",
    levelCap: 22,
    formTier: 1,
    hp: 180,
    atk: 26,
    def: 15,
    pillCost: 2,
    tribBoss: "bamboo_spirit",
    tribBossName: "青竹剑灵",
    tribStage: "bamboo",
    desc: "道基铸成，青玉流风护体，正式跻身仙门修士。",
  },
  {
    index: 3,
    name: "金丹境",
    tag: "结丹",
    color: "#C59B27",
    levelCap: 34,
    formTier: 2,
    hp: 380,
    atk: 54,
    def: 30,
    pillCost: 3,
    tribBoss: "sword_colossus",
    tribBossName: "万古剑魔",
    tribStage: "sword_tomb",
    desc: "紫府金丹璀璨生辉，脑后法环初现，寿元暴涨。",
  },
  {
    index: 4,
    name: "元婴境",
    tag: "凝婴",
    color: "#D97A2B",
    levelCap: 46,
    formTier: 2,
    hp: 680,
    atk: 96,
    def: 52,
    pillCost: 4,
    tribBoss: "inner_demon",
    tribBossName: "执念心魔主",
    tribStage: "demon_abyss",
    desc: "碎丹成婴，神魂出窍，执念尽散方可横渡魔渊。",
  },
  {
    index: 5,
    name: "化神境",
    tag: "化神",
    color: "#A63D55",
    levelCap: 58,
    formTier: 3,
    hp: 1120,
    atk: 155,
    def: 82,
    pillCost: 5,
    tribBoss: "abyss_lord",
    tribBossName: "执念魔尊",
    tribStage: "demon_abyss",
    desc: "神识覆盖万里，羽化仙衣披身，初握天地法则。",
  },
  {
    index: 6,
    name: "炼虚合体",
    tag: "合道",
    color: "#3D7BA6",
    levelCap: 70,
    formTier: 3,
    hp: 1750,
    atk: 235,
    def: 120,
    pillCost: 6,
    tribBoss: "frost_serpent",
    tribBossName: "玄冥冰蛟",
    tribStage: "frost_abyss",
    desc: "炼虚归真，肉身与天地灵脉相融，万法不侵。",
  },
  {
    index: 7,
    name: "大乘真仙",
    tag: "真仙",
    color: "#2C9688",
    levelCap: 82,
    formTier: 4,
    hp: 2600,
    atk: 345,
    def: 170,
    pillCost: 8,
    tribBoss: "celestial_general",
    tribBossName: "凌霄金甲神将",
    tribStage: "rosy_palace",
    desc: "仙姿谪尘，金阙神光绕体，举手可召星河剑阵。",
  },
  {
    index: 8,
    name: "太虚神王",
    tag: "神王",
    color: "#8A56E2",
    levelCap: 94,
    formTier: 4,
    hp: 3800,
    atk: 490,
    def: 235,
    pillCost: 10,
    tribBoss: "thunder_deity",
    tribBossName: "九天雷罚神君",
    tribStage: "thunder_court",
    desc: "执掌九霄雷罚，名列太虚神榜，号令诸天仙神。",
  },
  {
    index: 9,
    name: "鸿蒙神尊",
    tag: "至尊",
    color: "#D9A82C",
    levelCap: 100,
    formTier: 4,
    hp: 5500,
    atk: 700,
    def: 320,
    pillCost: 12,
    tribBoss: "chaos_progenitor",
    tribBossName: "鸿蒙太古神尊",
    tribStage: "primordial_chaos",
    desc: "开天造化之巅，一念万界生灭，终成神界至尊。",
  },
];

export interface CampaignChapterDef {
  stageId: StageId;
  chapterNum: number;
  title: string;
  recLevel: number;
  killsToBoss: number;
  storyIntro: string;
  bossLore: string;
  firstClearTreasure?: TreasureId;
  firstClearArt?: ArtId;
  firstClearStones: number;
  firstClearIron: number;
  firstClearPills: number;
}

export const CAMPAIGN_CHAPTERS: CampaignChapterDef[] = [
  {
    stageId: "terrace",
    chapterNum: 1,
    title: "第一章 · 终南问剑",
    recLevel: 1,
    killsToBoss: 45,
    storyIntro: "凡胎执铁剑初登终南古观，山门外浊鸦蔽日，唯有斩破太古浊龙，方得踏入修仙门庭。",
    bossLore: "盘踞古观龙脉百年的浊气之龙，吐息化墨蚀心。",
    firstClearTreasure: "devour_gourd",
    firstClearArt: "sword_rain",
    firstClearStones: 160,
    firstClearIron: 24,
    firstClearPills: 1,
  },
  {
    stageId: "bamboo",
    chapterNum: 2,
    title: "第二章 · 竹海听风",
    recLevel: 6,
    killsToBoss: 52,
    storyIntro: "入听雨竹海悟剑意，翠竹刀螂伏于溪畔。寻得风灵气旋，破青竹剑灵以铸道基。",
    bossLore: "竹海千年灵韵所化剑仙残影，身法轻灵难测。",
    firstClearArt: "willow_wind",
    firstClearStones: 220,
    firstClearIron: 35,
    firstClearPills: 2,
  },
  {
    stageId: "sword_tomb",
    chapterNum: 3,
    title: "第三章 · 残阳剑冢",
    recLevel: 13,
    killsToBoss: 60,
    storyIntro: "万古陨落剑修遗冢，断剑尸傀徘徊裂谷。唤醒古剑共鸣碑，降伏剑魔可得镇世重宝。",
    bossLore: "执念凝聚的万古剑魔，一剑斩落石裂天倾。",
    firstClearTreasure: "heaven_seal",
    firstClearStones: 300,
    firstClearIron: 50,
    firstClearPills: 2,
  },
  {
    stageId: "lava_hell",
    chapterNum: 4,
    title: "第四章 · 熔狱寻火",
    recLevel: 22,
    killsToBoss: 65,
    storyIntro: "撕裂凡魔界障，步入黑曜熔脉。浴地火淬炼金丹，直面焚天魔龙的滔天赤焰。",
    bossLore: "掌管魔渊地火的太古魔龙，鳞甲如赤金熔铁。",
    firstClearTreasure: "asura_banner",
    firstClearStones: 420,
    firstClearIron: 70,
    firstClearPills: 3,
  },
  {
    stageId: "blood_sea",
    chapterNum: 5,
    title: "第五章 · 血海修罗",
    recLevel: 31,
    killsToBoss: 70,
    storyIntro: "横渡骨桥血海，嗜血狂潮扑面而来。借血煞魔泉以战养战，斩落修罗王。",
    bossLore: "统率血海亿万怨魂的霸主，双戟撕裂虚空。",
    firstClearArt: "meteor_ember",
    firstClearStones: 560,
    firstClearIron: 90,
    firstClearPills: 3,
  },
  {
    stageId: "demon_abyss",
    chapterNum: 6,
    title: "第六章 · 葬渊斩念",
    recLevel: 40,
    killsToBoss: 75,
    storyIntro: "孤身踏入万魔葬渊，紫雷净化蚀心魔碑。破灭执念魔尊，方能飞升仙灵界。",
    bossLore: "魔渊最深处的执念化身，擅御紫渊心魔阵。",
    firstClearTreasure: "thunder_drum",
    firstClearStones: 720,
    firstClearIron: 120,
    firstClearPills: 4,
  },
  {
    stageId: "frost_abyss",
    chapterNum: 7,
    title: "第七章 · 寒潭碎冰",
    recLevel: 50,
    killsToBoss: 80,
    storyIntro: "初临仙灵界寒玉镜湖，九霄冰风刺骨。静心引爆寒莲，降服玄冥冰蛟。",
    bossLore: "蛰伏冰渊万年的玄冥神蛟，寒息可封神魂。",
    firstClearTreasure: "frost_mirror",
    firstClearStones: 920,
    firstClearIron: 150,
    firstClearPills: 4,
  },
  {
    stageId: "jade_lotus",
    chapterNum: 8,
    title: "第八章 · 瑶池问心",
    recLevel: 60,
    killsToBoss: 85,
    storyIntro: "九曲白玉荷桥碧波荡漾，青莲瑞台涤荡凡尘。切磋瑶台仙灵，承接十二品青莲。",
    bossLore: "瑶池清气孕育的绝世仙灵，莲波绵延生生不息。",
    firstClearTreasure: "jade_lotus_seat",
    firstClearStones: 1180,
    firstClearIron: 185,
    firstClearPills: 5,
  },
  {
    stageId: "rosy_palace",
    chapterNum: 9,
    title: "第九章 · 流霞叩关",
    recLevel: 70,
    killsToBoss: 90,
    storyIntro: "太虚天门近在咫尺，八角琼楼金甲守关。击溃凌霄神将，敲响叩开神界的东皇古钟。",
    bossLore: "镇守仙神天门的金甲神将，戟光耀眼如大日。",
    firstClearTreasure: "donghuang_bell",
    firstClearStones: 1480,
    firstClearIron: 230,
    firstClearPills: 6,
  },
  {
    stageId: "star_altar",
    chapterNum: 10,
    title: "第十章 · 星陨神道",
    recLevel: 80,
    killsToBoss: 95,
    storyIntro: "迈入太虚神界悬空星盘，二十八宿齐鸣。踏星河神道，力战太虚星辰龙神。",
    bossLore: "吞吐周天星辰的古神巨龙，龙鳞闪烁银白星芒。",
    firstClearArt: "heaven_needle",
    firstClearStones: 1880,
    firstClearIron: 280,
    firstClearPills: 7,
  },
  {
    stageId: "thunder_court",
    chapterNum: 11,
    title: "第十一章 · 紫金雷庭",
    recLevel: 90,
    killsToBoss: 100,
    storyIntro: "天宪昭昭，九天雷池阻道。执剑横挑雷罚神君，夺取杀伐第一阵图诛仙剑阵。",
    bossLore: "执掌神界刑罚的紫金雷君，周身雷戟震动八荒。",
    firstClearTreasure: "zhuxian_scroll",
    firstClearStones: 2350,
    firstClearIron: 340,
    firstClearPills: 8,
  },
  {
    stageId: "primordial_chaos",
    chapterNum: 12,
    title: "第十二章 · 太初封神",
    recLevel: 96,
    killsToBoss: 108,
    storyIntro: "终抵混沌阴阳尽头，昔日布衣少年已临神界绝巅。斩破鸿蒙太古神尊，执掌鸿蒙造化塔！",
    bossLore: "开天之前便已存在的太古神尊，一指崩碎星云。",
    firstClearTreasure: "hongmeng_pagoda",
    firstClearStones: 3500,
    firstClearIron: 500,
    firstClearPills: 12,
  },
];

export function getChapterByStage(stageId: StageId): CampaignChapterDef {
  return CAMPAIGN_CHAPTERS.find((c) => c.stageId === stageId) ?? CAMPAIGN_CHAPTERS[0];
}

export function getNextChapterStage(stageId: StageId): StageId | null {
  const idx = CAMPAIGN_CHAPTERS.findIndex((c) => c.stageId === stageId);
  if (idx < 0 || idx >= CAMPAIGN_CHAPTERS.length - 1) return null;
  return CAMPAIGN_CHAPTERS[idx + 1].stageId;
}

export interface SecretRealmDef {
  id: SecretRealmId;
  name: string;
  tag: string;
  color: string;
  biomeStage: StageId;
  unlockLevel: number;
  desc: string;
  specialty: string;
  xpMult: number;
  equipDropMult: number;
  ironMult: number;
  tomeMult: number;
  pillMult: number;
  stoneMult: number;
  rarityBonus: number;
  spawnRateMult: number;
}

export const SECRET_REALM_IDS: SecretRealmId[] = [
  "beast_blood_pool",
  "sword_vault",
  "thunder_forge",
  "jade_alchemy",
  "chaos_abyss",
];

export const SECRET_REALMS_DATA: Record<SecretRealmId, SecretRealmDef> = {
  beast_blood_pool: {
    id: "beast_blood_pool",
    name: "万妖血池",
    tag: "极速练级",
    color: "#2E7D5E",
    biomeStage: "bamboo",
    unlockLevel: 1,
    desc: "妖兽源源不绝涌出，经验倍率大幅提升，最适合冲刺等级突破瓶颈。",
    specialty: "经验 ×2.5 · 妖潮 ×1.85",
    xpMult: 2.5,
    equipDropMult: 1.0,
    ironMult: 1.1,
    tomeMult: 1.0,
    pillMult: 1.0,
    stoneMult: 1.25,
    rarityBonus: 0.04,
    spawnRateMult: 1.85,
  },
  sword_vault: {
    id: "sword_vault",
    name: "古剑藏宝窟",
    tag: "神装刷宝",
    color: "#C59B27",
    biomeStage: "sword_tomb",
    unlockLevel: 4,
    desc: "残剑遗冢埋藏无数仙器神兵，装备光柱爆率翻倍，藏宝妖统频繁现身。",
    specialty: "装备爆率 ×2.6 · 品质微升",
    xpMult: 1.55,
    equipDropMult: 2.6,
    ironMult: 1.35,
    tomeMult: 1.0,
    pillMult: 0.9,
    stoneMult: 1.3,
    rarityBonus: 0.16,
    spawnRateMult: 1.7,
  },
  thunder_forge: {
    id: "thunder_forge",
    name: "紫霄雷池",
    tag: "秘籍玄铁",
    color: "#7E57C2",
    biomeStage: "thunder_court",
    unlockLevel: 10,
    desc: "天雷淬铁炼碑，大量掉落炼器玄铁与未领悟功法玉简，速成满重神通。",
    specialty: "玄铁 ×2.6 · 秘籍 ×2.4",
    xpMult: 1.65,
    equipDropMult: 1.25,
    ironMult: 2.6,
    tomeMult: 2.4,
    pillMult: 1.0,
    stoneMult: 1.35,
    rarityBonus: 0.1,
    spawnRateMult: 1.75,
  },
  jade_alchemy: {
    id: "jade_alchemy",
    name: "瑶池丹境",
    tag: "破境灵丹",
    color: "#2C9688",
    biomeStage: "jade_lotus",
    unlockLevel: 18,
    desc: "灵莲瑞气凝结破境丹与海量灵石，渡劫突破与周天道躯淬炼首选。",
    specialty: "破境丹 ×2.6 · 灵石 ×2.2",
    xpMult: 1.55,
    equipDropMult: 1.15,
    ironMult: 1.2,
    tomeMult: 1.1,
    pillMult: 2.6,
    stoneMult: 2.2,
    rarityBonus: 0.12,
    spawnRateMult: 1.7,
  },
  chaos_abyss: {
    id: "chaos_abyss",
    name: "太虚无尽渊",
    tag: "神装冲层",
    color: "#D9A82C",
    biomeStage: "star_altar",
    unlockLevel: 30,
    desc: "高密度无尽试炼渊薮，经验与神装爆率俱佳，极易产出血红鸿蒙神器。",
    specialty: "经验 ×2.1 · 装备 ×2.4 · 极品爆率↑",
    xpMult: 2.1,
    equipDropMult: 2.4,
    ironMult: 1.8,
    tomeMult: 1.7,
    pillMult: 1.7,
    stoneMult: 2.0,
    rarityBonus: 0.35,
    spawnRateMult: 1.95,
  },
};

export interface SecretRealmTierDef {
  tier: number;
  label: string;
  monsterLevel: number;
  rewardMult: number;
  rarityBonus: number;
}

export const SECRET_REALM_TIERS: SecretRealmTierDef[] = [
  { tier: 1, label: "第一层 · 凡渊", monsterLevel: 1, rewardMult: 1.0, rarityBonus: 0 },
  { tier: 2, label: "第二层 · 聚灵", monsterLevel: 8, rewardMult: 1.25, rarityBonus: 0.05 },
  { tier: 3, label: "第三层 · 铸基", monsterLevel: 16, rewardMult: 1.5, rarityBonus: 0.1 },
  { tier: 4, label: "第四层 · 丹焰", monsterLevel: 25, rewardMult: 1.8, rarityBonus: 0.16 },
  { tier: 5, label: "第五层 · 凝婴", monsterLevel: 36, rewardMult: 2.1, rarityBonus: 0.22 },
  { tier: 6, label: "第六层 · 化神", monsterLevel: 48, rewardMult: 2.4, rarityBonus: 0.28 },
  { tier: 7, label: "第七层 · 虚空", monsterLevel: 60, rewardMult: 2.7, rarityBonus: 0.35 },
  { tier: 8, label: "第八层 · 真仙", monsterLevel: 73, rewardMult: 3.0, rarityBonus: 0.44 },
  { tier: 9, label: "第九层 · 神王", monsterLevel: 86, rewardMult: 3.3, rarityBonus: 0.55 },
  { tier: 10, label: "第十层 · 鸿蒙", monsterLevel: 98, rewardMult: 3.6, rarityBonus: 0.7 },
];

export function getSecretTierDef(tier: number): SecretRealmTierDef {
  const clamped = Math.max(1, Math.min(SECRET_REALM_TIERS.length, Math.floor(tier)));
  return SECRET_REALM_TIERS[clamped - 1];
}

export const EQUIP_SLOTS: EquipSlot[] = [
  "weapon",
  "robe",
  "helm",
  "amulet",
  "ring",
  "boots",
];

export const EQUIP_SLOT_META: Record<EquipSlot, { name: string; short: string }> = {
  weapon: { name: "神兵", short: "兵" },
  robe: { name: "道袍", short: "袍" },
  helm: { name: "发冠", short: "冠" },
  amulet: { name: "护符", short: "符" },
  ring: { name: "纳戒", short: "戒" },
  boots: { name: "步履", short: "履" },
};

export const EQUIP_RARITY_ORDER: EquipRarity[] = [
  "common",
  "spirit",
  "treasure",
  "epic",
  "immortal",
  "divine",
];

export const EQUIP_RARITY_META: Record<
  EquipRarity,
  {
    name: string;
    color: string;
    bg: string;
    mult: number;
    affixCount: number;
    pillarHeight: number;
    salvageStones: number;
    salvageIron: number;
  }
> = {
  common: {
    name: "凡品",
    color: "#8E9694",
    bg: "rgba(142,150,148,0.14)",
    mult: 1.0,
    affixCount: 1,
    pillarHeight: 2.8,
    salvageStones: 8,
    salvageIron: 2,
  },
  spirit: {
    name: "灵器",
    color: "#2E9668",
    bg: "rgba(46,150,104,0.15)",
    mult: 1.28,
    affixCount: 2,
    pillarHeight: 4.2,
    salvageStones: 18,
    salvageIron: 5,
  },
  treasure: {
    name: "宝器",
    color: "#3878C8",
    bg: "rgba(56,120,200,0.15)",
    mult: 1.62,
    affixCount: 2,
    pillarHeight: 5.8,
    salvageStones: 35,
    salvageIron: 10,
  },
  epic: {
    name: "真宝",
    color: "#8B5CF6",
    bg: "rgba(139,92,246,0.16)",
    mult: 2.08,
    affixCount: 3,
    pillarHeight: 7.4,
    salvageStones: 70,
    salvageIron: 20,
  },
  immortal: {
    name: "仙器",
    color: "#D99B26",
    bg: "rgba(217,155,38,0.18)",
    mult: 2.68,
    affixCount: 4,
    pillarHeight: 9.8,
    salvageStones: 145,
    salvageIron: 38,
  },
  divine: {
    name: "鸿蒙神器",
    color: "#D93829",
    bg: "rgba(217,56,41,0.18)",
    mult: 3.48,
    affixCount: 4,
    pillarHeight: 12.6,
    salvageStones: 280,
    salvageIron: 75,
  },
};

export function rarityRank(r: EquipRarity): number {
  return EQUIP_RARITY_ORDER.indexOf(r);
}

export function shouldAutoSalvage(rarity: EquipRarity, threshold: AutoSalvageRarity): boolean {
  if (threshold === "none") return false;
  return rarityRank(rarity) <= rarityRank(threshold);
}

export interface TreasureDef {
  id: TreasureId;
  name: string;
  tag: string;
  color: string;
  cd: number;
  passiveDesc: string;
  activeDesc: string;
  sourceHint: string;
  school: SchoolId;
  atkBonusPct: number;
  hpBonusPct: number;
  critBonus: number;
  cdCutBonus: number;
}

export const TREASURE_IDS: TreasureId[] = [
  "sword_box",
  "devour_gourd",
  "heaven_seal",
  "asura_banner",
  "thunder_drum",
  "frost_mirror",
  "jade_lotus_seat",
  "donghuang_bell",
  "zhuxian_scroll",
  "hongmeng_pagoda",
];

export const TREASURES_DATA: Record<TreasureId, TreasureDef> = {
  sword_box: {
    id: "sword_box",
    name: "青竹蜂云剑匣",
    tag: "初始本命",
    color: "#2B7A78",
    cd: 16,
    passiveDesc: "每星全伤 +4%、剑系伤害 +3%",
    activeDesc: "祭出 12 口青金灵剑贯落轰敌，并瞬回 35% 剑意。",
    sourceHint: "开局赠予",
    school: "sword",
    atkBonusPct: 0.04,
    hpBonusPct: 0,
    critBonus: 0.015,
    cdCutBonus: 0,
  },
  devour_gourd: {
    id: "devour_gourd",
    name: "紫金吞天葫",
    tag: "聚怪吸宝",
    color: "#C59B27",
    cd: 18,
    passiveDesc: "每星寻宝气运 +10%、道心 +4%",
    activeDesc: "强力牵引聚拢群妖并爆裂业火，化出灵丹且全图吸拾战利品。",
    sourceHint: "第1章·终南古观 首通",
    school: "fire",
    atkBonusPct: 0.03,
    hpBonusPct: 0.04,
    critBonus: 0,
    cdCutBonus: 0.01,
  },
  heaven_seal: {
    id: "heaven_seal",
    name: "玄黄番天印",
    tag: "震晕巨伤",
    color: "#D99B26",
    cd: 19,
    passiveDesc: "每星攻击 +5%、暴击伤害 +8%",
    activeDesc: "引动巨印震落大地，造成大范围重击并令妖群迟滞 3.5 秒。",
    sourceHint: "第3章·残阳剑冢 首通",
    school: "array",
    atkBonusPct: 0.05,
    hpBonusPct: 0.02,
    critBonus: 0.01,
    cdCutBonus: 0,
  },
  asura_banner: {
    id: "asura_banner",
    name: "血海修罗幡",
    tag: "狂战嗜血",
    color: "#B83B2A",
    cd: 20,
    passiveDesc: "每星攻击 +6%、击杀回春 +1",
    activeDesc: "展开 6 秒修罗血阵，期间全伤 +38% 并强化斩妖回血。",
    sourceHint: "第4章·熔狱焚谷 首通",
    school: "fire",
    atkBonusPct: 0.06,
    hpBonusPct: 0.01,
    critBonus: 0.02,
    cdCutBonus: 0,
  },
  thunder_drum: {
    id: "thunder_drum",
    name: "九霄神雷鼓",
    tag: "天雷群轰",
    color: "#7E57C2",
    cd: 17,
    passiveDesc: "每星冷却 -1.8%、暴击 +2%",
    activeDesc: "连轰 8 道分叉紫霄神雷，为四周敌群叠满雷印引爆。",
    sourceHint: "第6章·万魔葬渊 首通",
    school: "thunder",
    atkBonusPct: 0.04,
    hpBonusPct: 0,
    critBonus: 0.02,
    cdCutBonus: 0.018,
  },
  frost_mirror: {
    id: "frost_mirror",
    name: "玄冥寒玉镜",
    tag: "冰封清弹",
    color: "#3D7BA6",
    cd: 18,
    passiveDesc: "每星道心 +6%、防御 +5%",
    activeDesc: "冰封 15u 内妖潮 4 秒、粉碎全屏敌弹并获得 2.2 秒无敌。",
    sourceHint: "第7章·寒潭九霄 首通",
    school: "sword",
    atkBonusPct: 0.02,
    hpBonusPct: 0.06,
    critBonus: 0,
    cdCutBonus: 0.015,
  },
  jade_lotus_seat: {
    id: "jade_lotus_seat",
    name: "十二品青莲台",
    tag: "回春满意",
    color: "#2C9688",
    cd: 21,
    passiveDesc: "每星道心 +7%、常驻回春递增",
    activeDesc: "瞬回 45% 道心并蓄满剑意，三环青莲剑刃涤荡四方。",
    sourceHint: "第8章·瑶池莲境 首通",
    school: "sword",
    atkBonusPct: 0.03,
    hpBonusPct: 0.07,
    critBonus: 0.01,
    cdCutBonus: 0.012,
  },
  donghuang_bell: {
    id: "donghuang_bell",
    name: "太虚东皇钟",
    tag: "无敌金钟",
    color: "#E0B244",
    cd: 24,
    passiveDesc: "每星道心 +8%、全伤 +5%",
    activeDesc: "开启 3.2 秒金钟无敌，连续荡出三重镇世音波清扫群妖。",
    sourceHint: "第9章·流霞仙阙 首通",
    school: "array",
    atkBonusPct: 0.05,
    hpBonusPct: 0.08,
    critBonus: 0.01,
    cdCutBonus: 0.01,
  },
  zhuxian_scroll: {
    id: "zhuxian_scroll",
    name: "诛仙四剑阵图",
    tag: "杀伐绝阵",
    color: "#D93829",
    cd: 22,
    passiveDesc: "每星全伤 +8%、暴击 +2.5%",
    activeDesc: "四方降下绝仙巨剑，雷火交织轰灭阵内一切妖魔与首领。",
    sourceHint: "第11章·雷罚神庭 首通",
    school: "sword",
    atkBonusPct: 0.08,
    hpBonusPct: 0.02,
    critBonus: 0.025,
    cdCutBonus: 0.01,
  },
  hongmeng_pagoda: {
    id: "hongmeng_pagoda",
    name: "鸿蒙造化塔",
    tag: "至尊神器",
    color: "#F0C850",
    cd: 25,
    passiveDesc: "每星全伤 +10%、道心 +8%、寻宝 +12%",
    activeDesc: "剑雨、火陨、神雷三重齐发，刷新冲刺并获 6 秒全伤 +45%。",
    sourceHint: "第12章·太初鸿蒙 首通",
    school: "array",
    atkBonusPct: 0.1,
    hpBonusPct: 0.08,
    critBonus: 0.03,
    cdCutBonus: 0.02,
  },
};

export function rpgXpForLevel(level: number): number {
  const lv = Math.max(1, Math.min(100, Math.floor(level)));
  return Math.round(28 + lv * 18 + Math.pow(lv, 1.85) * 4.2);
}

export function getEnhanceCost(slot: EquipSlot, curEnhance: number): { stones: number; iron: number } {
  const baseMult = slot === "weapon" ? 1.2 : slot === "robe" ? 1.1 : 1.0;
  const lv = Math.max(0, curEnhance);
  return {
    stones: Math.round((25 + lv * 22 + lv * lv * 5.5) * baseMult),
    iron: Math.round((6 + lv * 5 + lv * lv * 1.4) * baseMult),
  };
}

export function getReforgeCost(item: EquipmentItem): { stones: number; iron: number } {
  const rMult = 1 + rarityRank(item.rarity) * 0.45;
  return {
    stones: Math.round((30 + item.level * 6) * rMult),
    iron: Math.round((5 + item.level * 0.8) * rMult),
  };
}

export function getTreasureRefineCost(curStars: number): { essence: number; stones: number } {
  const s = Math.max(1, Math.min(4, curStars));
  return {
    essence: s * 3 + 1,
    stones: s * 180,
  };
}

/**
 * Enemy scaling relative to DivineArtsSystem baseline (Lv.1 normal ~ 1.0x HP / 1.0x DMG).
 * Paired with computeRpgPlayerStats so Lv.96-100 God Realm players battle Lv.96-100 bosses smoothly.
 */
export function computeStageEnemyMultipliers(
  targetLevel: number,
  difficultyId: DifficultyId
): { hpMult: number; dmgMult: number; spdMult: number } {
  const diff = DIFFICULTIES_DATA[difficultyId];
  const lv = Math.max(1, Math.min(120, targetLevel));
  const d = lv - 1;
  const baseHp = 1 + d * 0.28 + Math.pow(d, 1.88) * 0.048;
  const baseDmg = 1 + d * 0.1 + Math.pow(d, 1.32) * 0.025;
  return {
    hpMult: baseHp * diff.enemyHpMult,
    dmgMult: baseDmg * diff.enemyDmgMult,
    spdMult: diff.enemySpdMult,
  };
}

const SLOT_PREFIX: Record<EquipRarity, string[]> = {
  common: ["凡铁", "粗麻", "青石", "朽木"],
  spirit: ["青玉", "灵纹", "流风", "玄铁"],
  treasure: ["紫霞", "碧海", "星银", "赤霄"],
  epic: ["凌霄", "太乙", "九幽", "玄冥"],
  immortal: ["太虚", "混元", "紫薇", "青莲"],
  divine: ["鸿蒙", "开天", "太初", "万道"],
};

const SLOT_NOUNS: Record<EquipSlot, string[]> = {
  weapon: ["长剑", "飞剑", "古锋", "道剑"],
  robe: ["道衣", "仙袍", "鹤氅", "云裳"],
  helm: ["道冠", "玉簪", "星冠", "莲冠"],
  amulet: ["玉佩", "镇符", "道玺", "心镜"],
  ring: ["灵戒", "乾坤戒", "纳戒", "星戒"],
  boots: ["草履", "云靴", "御风履", "踏星靴"],
};

const AFFIX_POOL: Array<{
  type: EquipAffixType;
  min: number;
  max: number;
  fmt: (v: number) => string;
  weight: number;
}> = [
  { type: "atkPct", min: 0.04, max: 0.16, fmt: (v) => `攻击 +${Math.round(v * 100)}%`, weight: 1.2 },
  { type: "hpPct", min: 0.05, max: 0.18, fmt: (v) => `道心 +${Math.round(v * 100)}%`, weight: 1.2 },
  { type: "defPct", min: 0.05, max: 0.18, fmt: (v) => `防御 +${Math.round(v * 100)}%`, weight: 1.0 },
  { type: "critRate", min: 0.02, max: 0.08, fmt: (v) => `暴击 +${(v * 100).toFixed(1)}%`, weight: 1.0 },
  { type: "critDmg", min: 0.08, max: 0.28, fmt: (v) => `暴伤 +${Math.round(v * 100)}%`, weight: 0.9 },
  { type: "cdCut", min: 0.02, max: 0.07, fmt: (v) => `冷却 -${(v * 100).toFixed(1)}%`, weight: 0.85 },
  { type: "moveSpd", min: 0.03, max: 0.1, fmt: (v) => `移速 +${Math.round(v * 100)}%`, weight: 0.8 },
  { type: "lifeOnKill", min: 0.5, max: 3.5, fmt: (v) => `斩妖回血 +${v.toFixed(1)}`, weight: 0.8 },
  { type: "xpPct", min: 0.05, max: 0.18, fmt: (v) => `经验 +${Math.round(v * 100)}%`, weight: 0.85 },
  { type: "intentRate", min: 0.05, max: 0.18, fmt: (v) => `剑意 +${Math.round(v * 100)}%`, weight: 0.8 },
  { type: "swordDmg", min: 0.06, max: 0.2, fmt: (v) => `剑系 +${Math.round(v * 100)}%`, weight: 0.6 },
  { type: "arrayDmg", min: 0.06, max: 0.2, fmt: (v) => `阵系 +${Math.round(v * 100)}%`, weight: 0.6 },
  { type: "thunderDmg", min: 0.06, max: 0.2, fmt: (v) => `雷系 +${Math.round(v * 100)}%`, weight: 0.6 },
  { type: "fireDmg", min: 0.06, max: 0.2, fmt: (v) => `火系 +${Math.round(v * 100)}%`, weight: 0.6 },
  { type: "lootLuck", min: 0.05, max: 0.16, fmt: (v) => `寻宝 +${Math.round(v * 100)}%`, weight: 0.65 },
];

let uidSeq = 1;
export function nextEquipUid(): string {
  uidSeq += 1;
  return `eq_${Date.now().toString(36)}_${uidSeq}_${Math.floor(Math.random() * 999)}`;
}

export function computeEquipmentScore(item: Pick<EquipmentItem, "rarity" | "baseAtk" | "baseHp" | "baseDef" | "affixes">): number {
  let s = item.baseAtk * 12 + item.baseHp * 1.4 + item.baseDef * 8;
  for (const af of item.affixes) {
    if (af.type === "extraOrbitSword") s += 160;
    else if (af.type === "doubleCleave") s += 200;
    else if (af.type === "critRate") s += af.value * 1400;
    else if (af.type === "atkPct") s += af.value * 1200;
    else if (af.type === "hpPct") s += af.value * 700;
    else s += af.value * 650;
  }
  return Math.round(s * (0.95 + rarityRank(item.rarity) * 0.08));
}

export function rollEquipmentRarity(level: number, bonus = 0, guaranteedMin?: EquipRarity): EquipRarity {
  const lvScale = Math.min(1.0, level / 95);
  const wDivine = Math.max(0.008, (0.015 + lvScale * 0.085) * (1 + bonus));
  const wImmortal = Math.max(0.04, (0.05 + lvScale * 0.16) * (1 + bonus * 0.75));
  const wEpic = Math.max(0.1, (0.14 + lvScale * 0.2) * (1 + bonus * 0.45));
  const wTreasure = 0.24 + lvScale * 0.12;
  const wSpirit = 0.28;
  const wCommon = Math.max(0.04, 0.27 - lvScale * 0.22 - bonus * 0.2);

  const total = wDivine + wImmortal + wEpic + wTreasure + wSpirit + wCommon;
  let r = Math.random() * total;
  let picked: EquipRarity = "common";
  if ((r -= wDivine) <= 0) picked = "divine";
  else if ((r -= wImmortal) <= 0) picked = "immortal";
  else if ((r -= wEpic) <= 0) picked = "epic";
  else if ((r -= wTreasure) <= 0) picked = "treasure";
  else if ((r -= wSpirit) <= 0) picked = "spirit";

  if (guaranteedMin && rarityRank(picked) < rarityRank(guaranteedMin)) {
    return guaranteedMin;
  }
  return picked;
}

export function rollAffixes(rarity: EquipRarity, level: number, slot: EquipSlot): EquipmentAffix[] {
  const meta = EQUIP_RARITY_META[rarity];
  const scale = 0.75 + Math.min(0.95, (level / 100) * 0.65) + rarityRank(rarity) * 0.11;
  const used = new Set<EquipAffixType>();
  const out: EquipmentAffix[] = [];

  for (let i = 0; i < meta.affixCount; i++) {
    const avail = AFFIX_POOL.filter((a) => !used.has(a.type));
    if (avail.length === 0) break;
    const sumW = avail.reduce((s, a) => s + a.weight, 0);
    let pick = Math.random() * sumW;
    let entry = avail[0];
    for (const a of avail) {
      pick -= a.weight;
      if (pick <= 0) {
        entry = a;
        break;
      }
    }
    used.add(entry.type);
    const val = (entry.min + Math.random() * (entry.max - entry.min)) * scale;
    out.push({
      type: entry.type,
      value: Number(val.toFixed(4)),
      label: entry.fmt(val),
    });
  }

  // Special divine/immortal signature affix
  if (rarity === "divine" || (rarity === "immortal" && Math.random() < 0.45)) {
    if (slot === "weapon" && Math.random() < 0.55) {
      out.push({ type: "doubleCleave", value: 1, label: "特技：拔剑双斩", isSpecial: true });
    } else {
      out.push({ type: "extraOrbitSword", value: 1, label: "特技：护体飞剑 +1", isSpecial: true });
    }
  }
  return out;
}

export function generateEquipmentDrop(
  itemLevel: number,
  rarityBonus = 0,
  options?: { guaranteedMin?: EquipRarity; forcedSlot?: EquipSlot; forcedSchool?: SchoolId }
): EquipmentItem {
  const lv = Math.max(1, Math.min(100, Math.round(itemLevel)));
  const slot = options?.forcedSlot ?? EQUIP_SLOTS[Math.floor(Math.random() * EQUIP_SLOTS.length)];
  const rarity = rollEquipmentRarity(lv, rarityBonus, options?.guaranteedMin);
  const rMult = EQUIP_RARITY_META[rarity].mult;
  const lvPow = 1 + (lv - 1) * 0.24 + Math.pow(lv - 1, 1.52) * 0.025;

  let baseAtk = 0;
  let baseHp = 0;
  let baseDef = 0;
  if (slot === "weapon") {
    baseAtk = Math.round(7 * lvPow * rMult);
    baseHp = Math.round(8 * lvPow * rMult);
  } else if (slot === "robe") {
    baseHp = Math.round(44 * lvPow * rMult);
    baseDef = Math.round(4 * lvPow * rMult);
  } else if (slot === "helm") {
    baseHp = Math.round(28 * lvPow * rMult);
    baseDef = Math.round(3 * lvPow * rMult);
    baseAtk = Math.round(2 * lvPow * rMult);
  } else if (slot === "amulet") {
    baseAtk = Math.round(4 * lvPow * rMult);
    baseHp = Math.round(22 * lvPow * rMult);
  } else if (slot === "ring") {
    baseAtk = Math.round(5 * lvPow * rMult);
    baseDef = Math.round(2 * lvPow * rMult);
  } else {
    baseHp = Math.round(20 * lvPow * rMult);
    baseDef = Math.round(3 * lvPow * rMult);
  }

  const prefixes = SLOT_PREFIX[rarity];
  const nouns = SLOT_NOUNS[slot];
  const name = `${prefixes[Math.floor(Math.random() * prefixes.length)]}${nouns[Math.floor(Math.random() * nouns.length)]}`;
  const affixes = rollAffixes(rarity, lv, slot);
  const item: EquipmentItem = {
    uid: nextEquipUid(),
    slot,
    rarity,
    name,
    level: lv,
    school: options?.forcedSchool,
    baseAtk,
    baseHp,
    baseDef,
    affixes,
    score: 0,
  };
  item.score = computeEquipmentScore(item);
  return item;
}

export function createStarterGear(): Partial<Record<EquipSlot, EquipmentItem>> {
  const weapon: EquipmentItem = {
    uid: "starter_weapon",
    slot: "weapon",
    rarity: "common",
    name: "凡铁长剑",
    level: 1,
    school: "sword",
    baseAtk: 6,
    baseHp: 8,
    baseDef: 0,
    affixes: [{ type: "atkPct", value: 0.04, label: "攻击 +4%" }],
    score: 0,
  };
  weapon.score = computeEquipmentScore(weapon);

  const robe: EquipmentItem = {
    uid: "starter_robe",
    slot: "robe",
    rarity: "common",
    name: "粗布道衣",
    level: 1,
    baseAtk: 0,
    baseHp: 30,
    baseDef: 3,
    affixes: [{ type: "hpPct", value: 0.04, label: "道心 +4%" }],
    score: 0,
  };
  robe.score = computeEquipmentScore(robe);

  return { weapon, robe };
}

export interface RpgPlayerStats {
  maxHp: number;
  atk: number;
  def: number;
  powerMult: number;
  critRate: number;
  critMult: number;
  damageReduction: number;
  armorMitigation: number;
  moveSpeedBonus: number;
  cdCut: number;
  passiveRegen: number;
  lifeOnKill: number;
  xpMult: number;
  magnetMult: number;
  intentRateBonus: number;
  schoolDmgBonus: Record<SchoolId, number>;
  extraOrbitSwords: number;
  doubleCleave: boolean;
  lootLuck: number;
  combatPower: number;
}

export function computeRpgPlayerStats(save: SaveData): RpgPlayerStats {
  const lv = Math.max(1, Math.min(100, save.playerLevel || 1));
  const realm = RPG_REALMS_DATA[Math.max(0, Math.min(RPG_REALMS_DATA.length - 1, save.rpgRealmIndex || 0))];
  const cult = computeCultivationBonuses(save.meridianLevels);
  const rootDef = ROOTS_DATA.find((r) => r.id === save.selectedRoot) ?? ROOTS_DATA[0];
  const rootLv = save.rootLevels[rootDef.id] ?? 0;

  // Base mortal-to-god growth curve
  const lvScale = 1 + (lv - 1) * 0.14 + Math.pow(lv - 1, 1.48) * 0.016;
  let flatAtk = 14 + (lv - 1) * 3.2 + Math.pow(lv - 1, 1.48) * 0.45 + realm.atk;
  let flatHp = 90 + (lv - 1) * 18 + Math.pow(lv - 1, 1.45) * 2.1 + realm.hp + cult.bonusMaxHp;
  let flatDef = 4 + (lv - 1) * 1.6 + Math.pow(lv - 1, 1.38) * 0.25 + realm.def;

  let atkPct = cult.damageBonus + (save.unlockedFusions?.length ?? 0) * 0.025;
  let hpPct = 0;
  let defPct = 0;
  let critRate = 0.06;
  let critMult = 1.55;
  let cdCut = cult.cooldownCut;
  let moveSpeedBonus = cult.moveSpeedBonus;
  let passiveRegen = cult.passiveRegenPerSec;
  let lifeOnKill = 0;
  let xpBonus = cult.xpBonus + (save.unlockedFusions?.length ?? 0) * 0.03;
  let magnetMult = cult.magnetMult;
  let intentRateBonus = cult.intentRateBonus;
  let lootLuck = 0;
  let extraOrbitSwords = 0;
  let doubleCleave = false;
  const schoolDmgBonus: Record<SchoolId, number> = { sword: 0, array: 0, thunder: 0, fire: 0 };

  if (rootDef.id === "mountain_still") flatHp += rootLv * 12;
  if (rootDef.id === "green_dao") {
    flatHp += rootLv * 16;
    passiveRegen += rootLv * 0.2;
  }
  if (rootDef.id === "purple_body") {
    atkPct += rootLv * 0.05;
    cdCut += rootLv * 0.03;
    moveSpeedBonus += rootLv * 0.025;
  }
  if (rootDef.id === "sword_mind") {
    intentRateBonus += rootLv * 0.08;
    schoolDmgBonus.sword += rootLv * 0.04;
  }

  // Equipment + Enhancement (+8% base stats per +level)
  for (const slot of EQUIP_SLOTS) {
    const item = save.equippedGear?.[slot];
    if (!item) continue;
    const enhLv = Math.max(0, Math.min(20, save.equipEnhanceLevels?.[slot] ?? 0));
    const enhMult = 1 + enhLv * 0.08;
    flatAtk += item.baseAtk * enhMult;
    flatHp += item.baseHp * enhMult;
    flatDef += item.baseDef * enhMult;

    for (const af of item.affixes) {
      switch (af.type) {
        case "atkPct":
          atkPct += af.value;
          break;
        case "hpPct":
          hpPct += af.value;
          break;
        case "defPct":
          defPct += af.value;
          break;
        case "critRate":
          critRate += af.value;
          break;
        case "critDmg":
          critMult += af.value;
          break;
        case "cdCut":
          cdCut += af.value;
          break;
        case "moveSpd":
          moveSpeedBonus += af.value;
          break;
        case "lifeOnKill":
          lifeOnKill += af.value;
          break;
        case "xpPct":
          xpBonus += af.value;
          break;
        case "intentRate":
          intentRateBonus += af.value;
          break;
        case "swordDmg":
          schoolDmgBonus.sword += af.value;
          break;
        case "arrayDmg":
          schoolDmgBonus.array += af.value;
          break;
        case "thunderDmg":
          schoolDmgBonus.thunder += af.value;
          break;
        case "fireDmg":
          schoolDmgBonus.fire += af.value;
          break;
        case "lootLuck":
          lootLuck += af.value;
          break;
        case "extraOrbitSword":
          extraOrbitSwords += Math.round(af.value);
          break;
        case "doubleCleave":
          doubleCleave = true;
          break;
      }
    }
  }

  // Equipped Magic Treasures passive scaling by star rating (1..5)
  for (const tid of save.equippedTreasures ?? [null, null]) {
    if (!tid) continue;
    const def = TREASURES_DATA[tid];
    const stars = Math.max(1, Math.min(5, save.unlockedTreasures?.[tid] ?? 1));
    atkPct += def.atkBonusPct * stars;
    hpPct += def.hpBonusPct * stars;
    critRate += def.critBonus * stars;
    cdCut += def.cdCutBonus * stars;
    if (tid === "devour_gourd") lootLuck += 0.1 * stars;
    if (tid === "hongmeng_pagoda") lootLuck += 0.12 * stars;
    if (tid === "asura_banner") lifeOnKill += 1.0 * stars;
    if (tid === "jade_lotus_seat") passiveRegen += 0.8 * stars;
    if (tid === "heaven_seal") critMult += 0.08 * stars;
    if (tid === "sword_box") schoolDmgBonus.sword += 0.03 * stars;
    if (tid === "frost_mirror") defPct += 0.05 * stars;
  }

  // Small passive collection bonus for unlocking treasures
  const ownedTreasureCount = Object.keys(save.unlockedTreasures ?? {}).length;
  atkPct += ownedTreasureCount * 0.02;

  const atk = Math.round(flatAtk * (1 + atkPct));
  const maxHp = Math.round(flatHp * (1 + hpPct));
  const def = Math.round(flatDef * (1 + defPct));
  const armorMitigation = Math.min(0.62, def / (def + 60 * lvScale));
  const powerMult = Math.max(0.8, atk / 18);

  critRate = Math.min(0.75, critRate);
  cdCut = Math.min(0.45, cdCut);

  const combatPower = Math.round(
    atk * 14 * (1 + critRate * (critMult - 1)) +
      maxHp * 1.15 +
      def * 9 +
      extraOrbitSwords * 180 +
      (doubleCleave ? 260 : 0) +
      realm.index * 120
  );

  return {
    maxHp,
    atk,
    def,
    powerMult,
    critRate,
    critMult,
    damageReduction: Math.min(0.55, cult.baseDamageReduction),
    armorMitigation,
    moveSpeedBonus: Math.min(0.6, moveSpeedBonus),
    cdCut,
    passiveRegen,
    lifeOnKill,
    xpMult: 1 + xpBonus,
    magnetMult,
    intentRateBonus,
    schoolDmgBonus,
    extraOrbitSwords: Math.min(2, extraOrbitSwords),
    doubleCleave,
    lootLuck,
    combatPower,
  };
}

export function computeRpgFormTier(realmIndex: number, playerLevel: number): ImmortalFormTier {
  const realm = RPG_REALMS_DATA[Math.max(0, Math.min(RPG_REALMS_DATA.length - 1, realmIndex))];
  const lvTier: ImmortalFormTier =
    playerLevel >= 71 ? 4 : playerLevel >= 47 ? 3 : playerLevel >= 25 ? 2 : playerLevel >= 13 ? 1 : 0;
  return Math.max(realm.formTier, lvTier) as ImmortalFormTier;
}

export function createDefaultMaxSecretWave(): Record<SecretRealmId, number> {
  return {
    beast_blood_pool: 0,
    sword_vault: 0,
    thunder_forge: 0,
    jade_alchemy: 0,
    chaos_abyss: 0,
  };
}

export function createDefaultEnhanceLevels(): Record<EquipSlot, number> {
  return {
    weapon: 0,
    robe: 0,
    helm: 0,
    amulet: 0,
    ring: 0,
    boots: 0,
  };
}
