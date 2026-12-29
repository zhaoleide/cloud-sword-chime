export type GameMode = "town" | "menu" | "playing" | "levelup" | "encounter" | "paused" | "victory" | "defeat";

export type PaceMode = "standard" | "condensed";

export type WorldTier = "mortal" | "demon" | "immortal" | "divine";

export type StageId =
  | "terrace"
  | "bamboo"
  | "sword_tomb"
  | "lava_hell"
  | "blood_sea"
  | "demon_abyss"
  | "frost_abyss"
  | "jade_lotus"
  | "rosy_palace"
  | "star_altar"
  | "thunder_court"
  | "primordial_chaos";

export type SceneryKey =
  | "pine"
  | "bamboo"
  | "swords"
  | "frost"
  | "lava_spire"
  | "bone_banner"
  | "demon_monolith"
  | "lotus_pavilion"
  | "jade_palace"
  | "star_pillar"
  | "thunder_halberd"
  | "chaos_sword";

export type LandmarkLayoutMode =
  | "ring_roads"
  | "winding_grove"
  | "rift_flanks"
  | "bridge_corridor"
  | "nine_palace"
  | "cross_avenue";

export type WeatherStyle =
  | "breeze"
  | "bamboo_leaves"
  | "rising_embers"
  | "crimson_rain"
  | "ghost_wisps"
  | "snowflakes"
  | "lotus_petals"
  | "starlight_rain"
  | "divine_lightning";

export type RealmId = "qi" | "foundation" | "core" | "nascent" | "ascension";

export type SchoolId = "sword" | "array" | "thunder" | "fire";

export type ArtSlotType = "main" | "sub" | "passive";

export type ArtId =
  // 4 main weapons
  | "taibai_sword"
  | "qiankun_disc"
  | "purple_seal"
  | "fire_furnace"
  // 12 sub arts (3 per school)
  | "shadow_split"
  | "sword_rain"
  | "willow_wind"
  | "bagua_seal"
  | "twin_orbit"
  | "qimen_bind"
  | "purple_palm_thunder"
  | "heaven_needle"
  | "thunder_pond"
  | "cinnabar_talisman"
  | "samadhi_ring"
  | "meteor_ember"
  // 6 passives
  | "sword_heart"
  | "qiankun_mind"
  | "thunder_scripture"
  | "green_gourd"
  | "breath_harmony"
  | "wind_step";

export type FusionId =
  | "cyan_lotus_song"
  | "ten_thousand_swords"
  | "starry_array"
  | "divine_thunder_edict"
  | "thunder_prison"
  | "karma_lotus_fire";

export type RootId = "sword_mind" | "mountain_still" | "purple_body" | "green_dao";

export type RelicId = "jade_cleave" | "jade_stillness" | "jade_thunder" | "jade_fortune";

export type MeridianId =
  | "meridian_heart"
  | "meridian_edge"
  | "meridian_armor"
  | "meridian_swift"
  | "meridian_spring"
  | "meridian_sea"
  | "meridian_reroll"
  | "meridian_nirvana";

export type ImmortalFormTier = 0 | 1 | 2 | 3 | 4;

export type DifficultyId = "story" | "normal" | "hard" | "nightmare" | "divine_hell";

export type RunKind = "campaign" | "secret_realm" | "tribulation";

export type SecretRealmId =
  | "beast_blood_pool"
  | "sword_vault"
  | "thunder_forge"
  | "jade_alchemy"
  | "chaos_abyss";

export type EquipSlot = "weapon" | "robe" | "helm" | "amulet" | "ring" | "boots";

export type EquipRarity = "common" | "spirit" | "treasure" | "epic" | "immortal" | "divine";

export type AutoSalvageRarity = "none" | "common" | "spirit" | "treasure";

export type EquipAffixType =
  | "atkPct"
  | "hpPct"
  | "defPct"
  | "critRate"
  | "critDmg"
  | "cdCut"
  | "moveSpd"
  | "lifeOnKill"
  | "xpPct"
  | "intentRate"
  | "swordDmg"
  | "arrayDmg"
  | "thunderDmg"
  | "fireDmg"
  | "extraOrbitSword"
  | "doubleCleave"
  | "lootLuck";

export interface EquipmentAffix {
  type: EquipAffixType;
  value: number;
  label: string;
  isSpecial?: boolean;
}

export interface EquipmentItem {
  uid: string;
  slot: EquipSlot;
  rarity: EquipRarity;
  name: string;
  level: number;
  school?: SchoolId;
  baseAtk: number;
  baseHp: number;
  baseDef: number;
  affixes: EquipmentAffix[];
  score: number;
}

export type TreasureId =
  | "sword_box"
  | "devour_gourd"
  | "heaven_seal"
  | "asura_banner"
  | "thunder_drum"
  | "frost_mirror"
  | "jade_lotus_seat"
  | "donghuang_bell"
  | "zhuxian_scroll"
  | "hongmeng_pagoda";

export interface GroundLootSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  magnetized: boolean;
  kind: "equip" | "tome" | "treasure" | "stones" | "pills" | "iron";
  rarity: EquipRarity;
  label: string;
  colorHex: string;
  equipItem?: EquipmentItem;
  artId?: ArtId;
  treasureId?: TreasureId;
  amount?: number;
}

export interface RunLootSummary {
  equips: number;
  tomes: number;
  treasures: number;
  stones: number;
  iron: number;
  pills: number;
  highlights: Array<{ label: string; color: string }>;
}

export interface EquippedTreasureHud {
  id: TreasureId;
  name: string;
  color: string;
  stars: number;
  cdLeft: number;
  cdMax: number;
  keyLabel: "E" | "Q";
}

export type PlayerActionState = "idle" | "moving" | "meditating" | "dashing" | "cleaving";

export type MonsterKind =
  | "crow"
  | "ink_archer"
  | "wolf"
  | "lunge_wolf"
  | "golem"
  | "ember_imp"
  | "sword_wraith"
  | "bamboo_mantis"
  | "frost_toad"
  | "shield_guard"
  | "banner_monk"
  | "elite_warden"
  | "shadow_clone";

export type BossKind =
  | "none"
  | "heart_sword"
  | "inner_demon"
  | "primordial_dragon"
  | "bamboo_spirit"
  | "sword_colossus"
  | "frost_serpent"
  | "flame_dragon"
  | "blood_asura"
  | "abyss_lord"
  | "lotus_immortal"
  | "celestial_general"
  | "astral_dragon"
  | "thunder_deity"
  | "chaos_progenitor";

export interface StageDefinition {
  id: StageId;
  world: WorldTier;
  name: string;
  subtitle: string;
  terrainTag: string;
  mechanicName: string;
  mechanicDesc: string;
  bossKind: BossKind;
  bossName: string;
  unlockCost: number;
  unlockRealmHint: RealmId | null;
  soulMult: number;
  accentColor: string;
  sceneryKey: SceneryKey;
  groundStyle: number;
  rimStyle: 0 | 1 | 2 | 3;
  layoutMode: LandmarkLayoutMode;
  weatherStyle: WeatherStyle;
  tintGround: string;
  tintSecondary: string;
  tintAccent: string;
  tintFog: string;
  tintSky: string;
  tintHorizon: string;
  tintCloudA: string;
  tintCloudB: string;
  tintPine: string;
  dustColor: string;
  baseDarkness: number;
  moveSpeedBonus: number;
  crowBias: number;
  wolfBias: number;
  golemBias: number;
  enemySpeedMult: number;
  heavyHpMult: number;
  extraRainBias: number;
}

export interface StageZone {
  id: number;
  kind:
    | "taiji_spring"
    | "bamboo_vortex"
    | "sword_stele"
    | "frost_lotus"
    | "lava_geyser"
    | "blood_fountain"
    | "abyss_obelisk"
    | "celestial_lotus"
    | "cloud_conduit"
    | "star_nexus"
    | "thunder_pillar"
    | "chaos_eye"
    | "encounter_shrine";
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  charge: number; // 0..1 resonance / meditation trigger progress
  cooldown: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ArtDefinition {
  id: ArtId;
  name: string;
  school: SchoolId;
  slot: ArtSlotType;
  maxLevel: number;
  color: string;
  summary: string;
  levelNotes: string[];
}

export interface FusionRecipe {
  id: FusionId;
  name: string;
  school: SchoolId;
  color: string;
  requiredMainOrSub: ArtId | ArtId[];
  requiredPartner: ArtId;
  description: string;
}

export interface RootDefinition {
  id: RootId;
  name: string;
  tag: string;
  color: string;
  baseDesc: string;
  perLevelDesc: string;
  maxLevel: number;
  costs: number[];
}

export interface RelicDefinition {
  id: RelicId;
  name: string;
  tag: string;
  color: string;
  cost: number;
  summary: string;
}

export interface MeridianDefinition {
  id: MeridianId;
  name: string;
  tag: string;
  color: string;
  maxLevel: number;
  costs: number[];
  summary: string;
  perRankLabel: string;
}

export interface CultivationBonuses {
  totalRanks: number;
  maxTotalRanks: number;
  realmTitle: string;
  bonusMaxHp: number;
  hpPerLevel: number;
  damageBonus: number;
  baseDamageReduction: number;
  bonusInvulnSec: number;
  moveSpeedBonus: number;
  cooldownCut: number;
  passiveRegenPerSec: number;
  pillHealMult: number;
  xpBonus: number;
  magnetMult: number;
  intentRateBonus: number;
  rerollsPerRun: number;
  revivesPerRun: number;
}

export interface EncounterChoice {
  id: "blood_temper" | "stele_rubbing" | "pill_furnace";
  title: string;
  tag: string;
  description: string;
  hint: string;
  color: string;
}

export interface RealmDefinition {
  id: RealmId;
  name: string;
  subNames: string[];
  standardStart: number;
  standardEnd: number;
  skyTop: string;
  skyHorizon: string;
  groundTint: string;
  groundAccent: string;
  cloudColorA: string;
  cloudColorB: string;
  fogColor: string;
  fogDensity: number;
  weather: "breeze" | "rain" | "night_rain" | "astral" | "golden";
  ambientIntensity: number;
  dirIntensity: number;
}

export interface UpgradeChoice {
  kind: "art" | "fusion";
  id: ArtId | FusionId;
  school: SchoolId;
  slotLabel: string;
  title: string;
  levelAfter: number;
  isNew: boolean;
  description: string;
  fusionHint?: string;
  fusionPartnerReady?: boolean;
}

export interface TribulationState {
  active: boolean;
  id: "none" | "foundation_tide" | "core_thunder" | "nascent_demon" | "dragon_ascension";
  title: string;
  subtitle: string;
  bannerTimer: number;
  progress: number;
  bossKind: BossKind;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossX: number;
  bossZ: number;
  bossPhase: number;
  bossHitFlash: number;
  bossRecoilX: number;
  bossAttackTimer: number;
  waveCount: number;
  maxWaves: number;
}

export interface VerdictRecord {
  id: string;
  timestamp: number;
  outcome: "victory" | "defeat";
  paceMode: PaceMode;
  stageId: StageId;
  stageName: string;
  mainArtId: ArtId;
  mainArtName: string;
  realmName: string;
  elapsed: number;
  kills: number;
  rootName: string;
  primarySchool: SchoolId;
  fusions: FusionId[];
  soulsEarned: number;
  calamityLevel?: number;
  poem: string[];
  skillStats?: SkillDamageEntry[];
  metrics?: RunCombatMetrics;
  runKind?: RunKind;
  difficulty?: DifficultyId;
  chapterNum?: number;
  secretWave?: number;
  levelsGained?: number;
  lootHighlights?: Array<{ label: string; color: string }>;
  firstClearRewardText?: string;
  nextStageId?: StageId | null;
  ascendedRealmName?: string;
}

export type DamageSourceId =
  | ArtId
  | FusionId
  | TreasureId
  | "treasure_skill"
  | "unsheathe_cleave"
  | "realm_zone";

export interface SkillDamageEntry {
  id: DamageSourceId;
  name: string;
  school: SchoolId;
  kind: "main" | "sub" | "passive" | "fusion" | "cleave" | "zone" | "treasure";
  level: number;
  maxLevel: number;
  damage: number;
  kills: number;
  dps: number;
  sharePct: number;
  color: string;
}

export interface RunCombatMetrics {
  totalDamage: number;
  dps: number;
  damageTaken: number;
  totalHealed: number;
  cleaveCount: number;
  fullCleaveCount: number;
  meditateSeconds: number;
  counterHits: number;
  elitesKilled: number;
}

export interface SaveData {
  swordSouls: number;
  selectedStage: StageId;
  unlockedStages: StageId[];
  selectedMainArt: ArtId;
  selectedRoot: RootId;
  rootLevels: Record<RootId, number>;
  meridianLevels: Record<MeridianId, number>;
  unlockedRelics: RelicId[];
  selectedRelic: RelicId | null;
  calamityLevel: number;
  maxCalamity: number;
  unlockedFusions: FusionId[];
  unlockedRealms: RealmId[];
  records: VerdictRecord[];
  muted: boolean;
  paceMode: PaceMode;
  // v5.0 Xianxia Action-RPG persistent state
  difficulty: DifficultyId;
  playerLevel: number;
  playerXp: number;
  rpgRealmIndex: number;
  clearedChapters: StageId[];
  runMode: "campaign" | "secret_realm";
  selectedSecretRealm: SecretRealmId;
  secretRealmTier: number;
  maxSecretWave: Record<SecretRealmId, number>;
  refineIron: number;
  breakthroughPills: number;
  daoPoints: number;
  treasureEssence: number;
  learnedArts: Partial<Record<ArtId, number>>;
  equippedSubArts: ArtId[];
  equippedPassives: ArtId[];
  equippedGear: Partial<Record<EquipSlot, EquipmentItem>>;
  inventory: EquipmentItem[];
  equipEnhanceLevels: Record<EquipSlot, number>;
  autoSalvageMaxRarity: AutoSalvageRarity;
  unlockedTreasures: Partial<Record<TreasureId, number>>;
  equippedTreasures: [TreasureId | null, TreasureId | null];
  // v6.0 Town / Quest / Camera persistence
  activeQuestId?: string | null;
  questAccepted?: boolean;
  questProgress?: Record<string, number>;
  completedQuests?: string[];
  cameraPitchMode?: CameraPitchMode;
  cameraZoom?: number;
  qualityPreset?: QualityPreset;
}

export interface MonsterSlot {
  active: boolean;
  kind: MonsterKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  damage: number;
  xpValue: number;
  hitFlash: number;
  staggerTimer: number;
  hitTiltX: number;
  aiTimer: number;
  lungeState: "none" | "telegraph" | "lunging";
  lungeDirX: number;
  lungeDirZ: number;
  dissolve: number; // 0 alive, 0..1 dying
  bisect: boolean;
  killAngle: number;
  deathColorR: number;
  deathColorG: number;
  deathColorB: number;
  thunderMarks: number;
  thunderDecay: number;
  burnTimer: number;
  burnDps: number;
  burnSource?: DamageSourceId;
  slowFactor: number;
  slowTimer: number;
  talismanTimer: number;
  talismanDmg: number;
  seed: number;
  scale: number;
  facing: number;
}

export interface SpiritOrb {
  active: boolean;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  value: number;
  healAmount: number; // >0 means crimson healing elixir pill
  magnetized: boolean;
  age: number;
}

export interface HazardCircle {
  active: boolean;
  kind:
    | "thunder_borrow"
    | "thunder_scorch"
    | "boss_breath"
    | "demon_wave"
    | "array_pillar"
    | "fire_pool"
    | "thunder_pond"
    | "qimen_pull"
    | "frost_nova";
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  triggered: boolean;
  damage: number;
  color: string;
  source?: DamageSourceId;
}

export interface ActiveProjectile {
  active: boolean;
  kind:
    | "enemy_orb"
    | "enemy_arc"
    | "sword_arc"
    | "lotus_blade"
    | "fire_ring"
    | "thunder_bolt_shot"
    | "willow_wheel"
    | "bamboo_leaf"
    | "stele_blade"
    | "fire_orb_toss";
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
  maxLife: number;
  damage: number;
  angle: number;
  color: string;
  pierce: number;
  returning?: boolean;
  source?: DamageSourceId;
  hitIds: Set<number>;
}

export interface LotusField {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  damage: number;
}

export interface LightningBoltVfx {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  color: string;
  life: number;
  maxLife: number;
  width: number;
  isDivine?: boolean;
  hasForks?: boolean;
}

export interface SkySwordVfx {
  active: boolean;
  x: number;
  z: number;
  startY: number;
  tiltX: number;
  tiltZ: number;
  yaw: number;
  scale: number;
  age: number;
  dropDuration: number;
  holdDuration: number;
  fadeDuration: number;
  damage: number;
  radius: number;
  colorR: number;
  colorG: number;
  colorB: number;
  impactDone: boolean;
  isColossal: boolean;
  source?: DamageSourceId;
}

export interface MeteorVfx {
  active: boolean;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  age: number;
  flightDuration: number;
  aftermathDuration: number;
  radius: number;
  damage: number;
  detonateTalismans: boolean;
  impactDone: boolean;
  seed: number;
  source?: DamageSourceId;
}

export interface BloomLotusVfx {
  active: boolean;
  style: number; // 0=cyan lotus, 1=karma red lotus, 2=samadhi fire ring, 3=bagua shock ring, 4=thunder/talisman seal
  x: number;
  y: number;
  z: number;
  radius: number;
  age: number;
  duration: number;
  r: number;
  g: number;
  b: number;
  seed: number;
  rotSpeed: number;
}

export interface StarLinkVfx {
  active: boolean;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  life: number;
  maxLife: number;
}

export interface SlashArcVfx {
  x: number;
  z: number;
  angle: number;
  radius: number;
  arcSpan: number;
  color: string;
  life: number;
  maxLife: number;
  isFullCleave: boolean;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
  additive: boolean;
}

export interface HitStreakVfx {
  active: boolean;
  x: number;
  y: number;
  z: number;
  angle: number;
  length: number;
  width: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

export interface HudSnapshot {
  mode: GameMode;
  elapsed: number;
  wallElapsed: number;
  targetDuration: number;
  paceMode: PaceMode;
  stageId: StageId;
  stageName: string;
  calamityLevel: number;
  selectedRelic: RelicId | null;
  realmId: RealmId;
  realmName: string;
  subRealmName: string;
  xpRatio: number;
  hp: number;
  maxHp: number;
  swordIntent: number; // 0..1
  playerState: PlayerActionState;
  meditateProgress: number; // 0..1 while settling into stillness
  windBuffTimer: number;
  kills: number;
  activeMonsters: number;
  level: number;
  mainArt: { id: ArtId; name: string; school: SchoolId; level: number; color: string; maxLevel: number; summary: string; levelNote: string };
  subArts: Array<{ id: ArtId; name: string; school: SchoolId; level: number; color: string; maxLevel: number; summary: string; levelNote: string }>;
  passives: Array<{ id: ArtId; name: string; school: SchoolId; level: number; color: string; maxLevel: number; summary: string; levelNote: string }>;
  fusions: Array<{ id: FusionId; name: string; school: SchoolId; color: string; description: string }>;
  skillStats: SkillDamageEntry[];
  metrics: RunCombatMetrics;
  tribulation: TribulationState;
  muted: boolean;
  fps: number;
  drawCalls: number;
  swordSouls: number;
  noticeText: string;
  noticeTimer: number;
  choices: UpgradeChoice[];
  encounterChoices: EncounterChoice[];
  rerollsLeft: number;
  maxRerolls: number;
  revivesLeft: number;
  cultivationTitle: string;
  cultivationRank: number;
  formTier: ImmortalFormTier;
  formName: string;
  latestVerdict: VerdictRecord | null;
  // v5.0 RPG HUD fields
  difficulty: DifficultyId;
  difficultyName: string;
  runKind: RunKind;
  rpgRealmIndex: number;
  rpgRealmName: string;
  subjugationPct: number;
  bossReadyToSummon: boolean;
  secretRealmName: string;
  secretWave: number;
  secretXpMult: number;
  equippedTreasures: Array<EquippedTreasureHud | null>;
  runLootSummary: RunLootSummary;
  combatPower: number;
  compass: {
    realmId: RealmId;
    world: WorldTier;
    stageName: string;
    rimStyle: 0 | 1 | 2 | 3;
    groundStyle: number;
    isDarkScene: boolean;
    arenaRadius: number;
    playerX: number;
    playerZ: number;
    facingX: number;
    facingZ: number;
    zones: Array<{ kind: StageZone["kind"]; x: number; z: number; color: string }>;
    boss: { x: number; z: number; name: string } | null;
    elapsed: number;
  };
  // v6.0 Town, Quest, Camera, Exploration & Full Map fields
  townPanelOpen?: boolean;
  cameraPitchMode?: CameraPitchMode;
  cameraPitchLabel?: string;
  cameraZoom?: number;
  interactTarget?: InteractTargetHud | null;
  questTracker?: QuestTrackerHud | null;
  activeDialogue?: ActiveDialogueHud | null;
  fullMapOpen?: boolean;
  currentRegionName?: string;
  mapOverlayData?: MapOverlayData;
  swordFlight?: boolean;
  qualityPreset?: QualityPreset;
  qualityLabel?: string;
}

export interface DebugGameState {
  mode: GameMode;
  fps: number;
  drawCalls: number;
  /** v7.3 perf telemetry: scene triangles, live GPU programs/geometries/textures, adaptive render scale */
  renderStats?: { triangles: number; programs: number; geometries: number; textures: number; renderScale: number; msaa: number };
  elapsed: number;
  wallElapsed: number;
  targetDuration: number;
  paceMode: PaceMode;
  world: WorldTier;
  stageId: StageId;
  stageName: string;
  groundStyle: number;
  rimStyle: 0 | 1 | 2 | 3;
  unlockedStagesCount: number;
  calamityLevel: number;
  selectedRelic: RelicId | null;
  runDamageBonus: number;
  arenaRadius: number;
  realm: RealmId;
  realmName: string;
  subRealm: string;
  mainArtId: ArtId;
  player: {
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    state: PlayerActionState;
    swordIntent: number;
    windBuffTimer: number;
    root: RootId;
    level: number;
    formTier: ImmortalFormTier;
    formName: string;
    levelUpBurst: number;
  };
  activeMonsters: number;
  hitStreaksActive: number;
  enemyProjectiles: number;
  archetypes: {
    ink_archer: number;
    lunge_wolf: number;
    banner_monk: number;
    ember_imp: number;
    sword_wraith: number;
    bamboo_mantis: number;
    frost_toad: number;
    shield_guard: number;
    telegraphed: number;
  };
  totalKills: number;
  totalDamageDealt: number;
  skillStatsCount: number;
  arts: Array<{ id: ArtId; slot: ArtSlotType; level: number }>;
  passives: Array<{ id: ArtId; level: number }>;
  fusions: FusionId[];
  zones: Array<{ kind: StageZone["kind"]; x: number; z: number; charge: number }>;
  tribulation: {
    active: boolean;
    id: TribulationState["id"];
    bossKind: BossKind;
    bossHp: number;
    bossMaxHp: number;
    bossPhase: number;
  };
  vfx?: {
    skySwords: number;
    meteors: number;
    bloomLotuses: number;
    monsterTags: number;
    arrayLinks: number;
    cinemaDim: number;
  };
  swordSouls: number;
  cultivationRank: number;
  cultivationTitle: string;
  rerollsLeft: number;
  revivesLeft: number;
  v4?: {
    dynamicLights: number;
    bisectedKills: number;
    combatPopups: number;
    playerActionPose: "tier" | "meditate" | "cleave";
  };
  v5?: {
    difficulty: DifficultyId;
    runKind: RunKind;
    playerLevel: number;
    rpgRealmIndex: number;
    rpgRealmName: string;
    combatPower: number;
    atk: number;
    def: number;
    critRate: number;
    groundLootCount: number;
    inventoryCount: number;
    equippedCount: number;
    learnedArtsCount: number;
    equippedTreasures: Array<TreasureId | null>;
    treasureCooldowns: [number, number];
    subjugationPct: number;
    bossReadyToSummon: boolean;
    secretWave: number;
    daoPoints: number;
    refineIron: number;
    breakthroughPills: number;
    treasureEssence: number;
    clearedChaptersCount: number;
  };
  v6?: {
    inTown: boolean;
    townPanelOpen: boolean;
    cameraPitchMode: CameraPitchMode;
    cameraZoom: number;
    activeQuestId: string | null;
    questAccepted: boolean;
    questCompletedCount: number;
    nearbyInteractId: string | null;
    obstaclesCount: number;
    platformsCount: number;
    chestsOpened: number;
    chestsTotal: number;
    breakablesBroken: number;
    breakablesTotal: number;
    currentRegionName: string;
    playerY: number;
    fullMapOpen: boolean;
    activeSecretTheme: SecretRealmId | null;
  };
  v7?: {
    townRadius: number;
    swordFlight: boolean;
    cavesTotal: number;
    cavesExplored: number;
    waterfallsCount: number;
    regionsCount: number;
    oceanEnabled: boolean;
    buildingsCount: number;
    layoutArchetype: ChapterLayoutArchetype;
    chapterStructuresCount: number;
  };
}

// ====== v6.0 Town, NPCs, Main Quest Chain, 3D Terrain, Exploration & Camera Types ======
export type CameraPitchMode = "scroll" | "diablo" | "tactical";
export type QualityPreset = "performance" | "balanced" | "ultra";

export type NpcId =
  | "elder_xuanji"
  | "smith_ouye"
  | "keeper_qingwei"
  | "alchemist_qinglian"
  | "envoy_tianshu";

export type QuestObjectiveType =
  | "talk_npc"
  | "break_props"
  | "open_chests"
  | "kill_elites"
  | "clear_stage"
  | "reach_realm"
  | "secret_realm_run"
  | "enhance_any";

export interface QuestObjective {
  id: string;
  type: QuestObjectiveType;
  label: string;
  target: number;
  stageId?: StageId;
  realmIndex?: number;
}

export interface QuestReward {
  stones: number;
  iron: number;
  pills: number;
  dao: number;
  essence?: number;
  equipRarity?: EquipRarity;
}

export interface QuestDefinition {
  id: string;
  index: number;
  title: string;
  summary: string;
  recLevel: number;
  targetMode: "town" | "campaign" | "secret_realm";
  targetStage?: StageId;
  targetSecretRealm?: SecretRealmId;
  introDialogue: string[];
  completeDialogue: string[];
  objectives: QuestObjective[];
  rewards: QuestReward;
}

export type CavePanelTab = "campaign" | "secret_realms" | "equipment" | "skills" | "treasures" | "cultivation";

export interface TownNpcDef {
  id: NpcId;
  name: string;
  title: string;
  x: number;
  z: number;
  color: string;
  robeTint: string;
  spriteTier: ImmortalFormTier;
  caveTab?: CavePanelTab;
  actionLabel?: string;
  greeting: string[];
}

export type ChapterLayoutArchetype =
  | "town_hub"
  | "sect_sanctuary"
  | "water_bridges"
  | "ancient_ruins"
  | "fortress_citadel"
  | "frost_bastion"
  | "celestial_court";

export interface TerrainPlatform {
  id: string;
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  height: number;
  rampLen: number;
  rampDir?: "south" | "north" | "east" | "west" | "all";
  style?: "stone" | "pier" | "cliff_terrace" | "bridge";
  accentColor?: string;
}

export interface MapObstacle {
  id: string;
  kind:
    | "pillar"
    | "wall"
    | "arch_post"
    | "crag"
    | "forge"
    | "pavilion_post"
    | "palace"
    | "pagoda"
    | "pavilion"
    | "house"
    | "cliff"
    | "lighthouse"
    | "stele"
    | "boat"
    | "corridor"
    | "fortress_wall"
    | "watchtower"
    | "ruin";
  x: number;
  z: number;
  radius: number;
  height: number;
  width?: number;
  depth?: number;
  rotY?: number;
  hasArch?: boolean;
  archSpan?: number;
  archRotY?: number;
  hasLantern?: boolean;
  color?: string;
  roofColor?: string;
}

export interface MapCave {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  z: number;
  facingAngle: number;
  color: string;
  explored: boolean;
  rewardKind: "treasure_hoard" | "spirit_spring" | "ancient_sword_tomb";
}

export interface MapWaterfall {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  rotY: number;
  color: string;
}

export interface MapRegion {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  discovered: boolean;
}

export interface MapChest {
  id: string;
  tier: "wood" | "gilt" | "jade";
  name: string;
  x: number;
  y: number;
  z: number;
  opened: boolean;
  color: string;
}

export interface BreakableProp {
  id: string;
  kind: "alchemy_urn" | "sword_cask" | "spirit_ore" | "demon_crystal";
  x: number;
  y: number;
  z: number;
  radius: number;
  broken: boolean;
  color: string;
}

export interface SecretThemeOverride {
  name: string;
  sceneryKey: SceneryKey;
  secondaryScenery: SceneryKey;
  weatherStyle: WeatherStyle;
  groundStyle?: number;
  rimStyle?: 0 | 1 | 2 | 3;
  layoutMode?: StageDefinition["layoutMode"];
  tintGround: string;
  tintSecondary: string;
  tintAccent: string;
  tintFog: string;
  tintSky: string;
  tintHorizon: string;
  tintCloudA: string;
  tintCloudB: string;
  dustColor: string;
  baseDarkness: number;
  archAccentColor: string;
}

export interface WorldLabelItem {
  x: number;
  y: number;
  z: number;
  text: string;
  subText?: string;
  color: string;
  badge?: "!" | "?" | "F";
  prominent?: boolean;
}

export interface InteractTargetHud {
  id: string;
  kind: "npc" | "portal" | "chest" | "boss_altar" | "cave";
  label: string;
  subLabel?: string;
  color: string;
}

export interface QuestTrackerHud {
  questId: string;
  index: number;
  title: string;
  summary: string;
  ready: boolean;
  objectives: Array<{ label: string; current: number; target: number; done: boolean }>;
  targetMode: "town" | "campaign" | "secret_realm";
  targetStage?: StageId;
  targetSecretRealm?: SecretRealmId;
  completedCount: number;
  totalQuests: number;
}

export interface ActiveDialogueHud {
  npcId: NpcId;
  npcName: string;
  npcTitle: string;
  npcColor: string;
  lines: string[];
  caveTab?: CavePanelTab;
  actionLabel?: string;
  questSection?: {
    title: string;
    ready: boolean;
    objectives: Array<{ label: string; current: number; target: number; done: boolean }>;
    rewardText: string;
    targetMode: "town" | "campaign" | "secret_realm";
    targetStage?: StageId;
    targetSecretRealm?: SecretRealmId;
  };
}

export interface MapOverlayData {
  isTown: boolean;
  hasCoastalBay: boolean;
  oceanColor: string;
  platforms: Array<{ x: number; z: number; rx: number; rz: number; name: string; style?: TerrainPlatform["style"] }>;
  obstacles: Array<{ x: number; z: number; radius: number }>;
  landmarks: Array<{
    kind:
      | "palace"
      | "pagoda"
      | "pavilion"
      | "lighthouse"
      | "cliff"
      | "corridor"
      | "fortress_wall"
      | "watchtower"
      | "ruin";
    x: number;
    z: number;
    radius: number;
    width?: number;
    depth?: number;
  }>;
  regions: Array<{ id: string; x: number; z: number; name: string; discovered: boolean }>;
  chests: Array<{ x: number; z: number; opened: boolean; tier: MapChest["tier"]; color: string }>;
  breakables: Array<{ x: number; z: number; broken: boolean }>;
  caves: Array<{ id: string; name: string; x: number; z: number; color: string; explored: boolean }>;
  waterfalls: Array<{ x: number; z: number }>;
  npcs: Array<{ id: NpcId; name: string; title: string; x: number; z: number; color: string; badge?: "!" | "?" }>;
  portal: { x: number; z: number } | null;
  bossAltar: { x: number; z: number } | null;
}
