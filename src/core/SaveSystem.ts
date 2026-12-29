import { ARTS_DATA, createDefaultMeridians, getMeridianDef, isMainArtId, isRelicId, MERIDIAN_IDS } from "../data/artsData";
import {
  CAMPAIGN_CHAPTERS,
  createDefaultEnhanceLevels,
  createDefaultMaxSecretWave,
  createStarterGear,
  DIFFICULTIES_DATA,
  EQUIP_RARITY_META,
  EQUIP_SLOTS,
  generateEquipmentDrop,
  getChapterByStage,
  getEnhanceCost,
  getNextChapterStage,
  getReforgeCost,
  getTreasureRefineCost,
  nextEquipUid,
  rarityRank,
  rollAffixes,
  RPG_REALMS_DATA,
  rpgXpForLevel,
  SECRET_REALM_IDS,
  shouldAutoSalvage,
  TREASURE_IDS,
  TREASURES_DATA,
} from "../data/rpgData";
import { STAGE_IDS } from "../data/stagesData";
import { getNextQuestId, getQuestById } from "../data/worldContentData";
import type {
  ArtId,
  AutoSalvageRarity,
  CameraPitchMode,
  DifficultyId,
  EquipSlot,
  EquipmentItem,
  FusionId,
  MeridianId,
  PaceMode,
  QualityPreset,
  QuestObjective,
  QuestObjectiveType,
  RealmId,
  RelicId,
  RootId,
  SaveData,
  SecretRealmId,
  StageId,
  TreasureId,
  VerdictRecord,
} from "../types";

const STORAGE_KEY = "cloud_sword_chime_rpg_v5";
const MAX_RECORDS = 30;
const MAX_INVENTORY = 60;

export function createDefaultSave(): SaveData {
  return {
    swordSouls: 120,
    selectedStage: "terrace",
    unlockedStages: ["terrace"],
    selectedMainArt: "taibai_sword",
    selectedRoot: "sword_mind",
    rootLevels: {
      sword_mind: 1,
      mountain_still: 0,
      purple_body: 0,
      green_dao: 0,
    },
    meridianLevels: createDefaultMeridians(),
    unlockedRelics: [],
    selectedRelic: null,
    calamityLevel: 0,
    maxCalamity: 1,
    unlockedFusions: [],
    unlockedRealms: ["qi"],
    records: [],
    muted: false,
    paceMode: "standard",
    // v5.0 Xianxia Action-RPG persistent defaults (Mortal Lv.1 start!)
    difficulty: "normal",
    playerLevel: 1,
    playerXp: 0,
    rpgRealmIndex: 0,
    clearedChapters: [],
    runMode: "campaign",
    selectedSecretRealm: "beast_blood_pool",
    secretRealmTier: 1,
    maxSecretWave: createDefaultMaxSecretWave(),
    refineIron: 30,
    breakthroughPills: 1,
    daoPoints: 2,
    treasureEssence: 4,
    learnedArts: {
      taibai_sword: 1,
      shadow_split: 1,
      sword_heart: 1,
    },
    equippedSubArts: ["shadow_split"],
    equippedPassives: ["sword_heart"],
    equippedGear: createStarterGear(),
    inventory: [],
    equipEnhanceLevels: createDefaultEnhanceLevels(),
    autoSalvageMaxRarity: "none",
    unlockedTreasures: {
      sword_box: 1,
    },
    equippedTreasures: ["sword_box", null],
    // v6.0 Town, Quest & Camera persistence
    activeQuestId: "q01_mortal_oath",
    questAccepted: true,
    questProgress: {},
    completedQuests: [],
    cameraPitchMode: "scroll",
    cameraZoom: 1.0,
    qualityPreset: "balanced",
  };
}

function isValidRoot(value: unknown): value is RootId {
  return (
    value === "sword_mind" ||
    value === "mountain_still" ||
    value === "purple_body" ||
    value === "green_dao"
  );
}

function isValidStage(value: unknown): value is StageId {
  return typeof value === "string" && (STAGE_IDS as string[]).includes(value);
}

function isValidDifficulty(value: unknown): value is DifficultyId {
  return typeof value === "string" && value in DIFFICULTIES_DATA;
}

function isValidSecretRealm(value: unknown): value is SecretRealmId {
  return typeof value === "string" && (SECRET_REALM_IDS as string[]).includes(value);
}

function isValidTreasure(value: unknown): value is TreasureId {
  return typeof value === "string" && (TREASURE_IDS as string[]).includes(value);
}

function isValidArt(value: unknown): value is ArtId {
  return typeof value === "string" && value in ARTS_DATA;
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export class SaveSystem {
  private data: SaveData;

  private saveTimer = 0;
  private wroteOnce = false;
  private flushHooked = false;

  constructor() {
    this.data = this.load();
  }

  get snapshot(): SaveData {
    return this.data;
  }

  private sanitizeSave(parsed: Partial<SaveData>): SaveData {
    const fallback = createDefaultSave();

    const rootLevels: Record<RootId, number> = {
      sword_mind: Math.max(0, Math.min(5, Number(parsed.rootLevels?.sword_mind ?? 1) || 0)),
      mountain_still: Math.max(0, Math.min(5, Number(parsed.rootLevels?.mountain_still ?? 0) || 0)),
      purple_body: Math.max(0, Math.min(5, Number(parsed.rootLevels?.purple_body ?? 0) || 0)),
      green_dao: Math.max(0, Math.min(5, Number(parsed.rootLevels?.green_dao ?? 0) || 0)),
    };
    if (
      rootLevels.sword_mind === 0 &&
      rootLevels.mountain_still === 0 &&
      rootLevels.purple_body === 0 &&
      rootLevels.green_dao === 0
    ) {
      rootLevels.sword_mind = 1;
    }

    const meridianLevels = createDefaultMeridians();
    if (parsed.meridianLevels && typeof parsed.meridianLevels === "object") {
      for (const mid of MERIDIAN_IDS) {
        const def = getMeridianDef(mid);
        const raw = Number((parsed.meridianLevels as Record<string, unknown>)[mid] ?? 0);
        meridianLevels[mid] = Number.isFinite(raw)
          ? Math.max(0, Math.min(def.maxLevel, Math.floor(raw)))
          : 0;
      }
    }

    const selectedRoot =
      isValidRoot(parsed.selectedRoot) && rootLevels[parsed.selectedRoot] > 0
        ? parsed.selectedRoot
        : "sword_mind";

    const unlockedRealms: RealmId[] = Array.isArray(parsed.unlockedRealms)
      ? Array.from(new Set(parsed.unlockedRealms.filter((x): x is RealmId => typeof x === "string") as RealmId[]))
      : ["qi"];

    const unlockedStagesSet = new Set<StageId>(["terrace"]);
    if (Array.isArray(parsed.unlockedStages)) {
      for (const s of parsed.unlockedStages) {
        if (isValidStage(s)) unlockedStagesSet.add(s);
      }
    }
    const unlockedStages = Array.from(unlockedStagesSet);
    const clearedChapters = Array.isArray(parsed.clearedChapters)
      ? Array.from(new Set(parsed.clearedChapters.filter((s): s is StageId => isValidStage(s))))
      : [];
    const selectedStage =
      isValidStage(parsed.selectedStage) && unlockedStagesSet.has(parsed.selectedStage)
        ? parsed.selectedStage
        : "terrace";

    const selectedMainArt: ArtId = isMainArtId(parsed.selectedMainArt)
      ? parsed.selectedMainArt
      : "taibai_sword";

    const learnedArts: Partial<Record<ArtId, number>> = { ...fallback.learnedArts };
    if (parsed.learnedArts && typeof parsed.learnedArts === "object") {
      for (const [k, v] of Object.entries(parsed.learnedArts)) {
        if (isValidArt(k)) {
          learnedArts[k] = Math.max(1, Math.min(ARTS_DATA[k].maxLevel, Math.floor(Number(v) || 1)));
        }
      }
    }
    learnedArts[selectedMainArt] = learnedArts[selectedMainArt] ?? 1;

    const equippedSubArts = Array.isArray(parsed.equippedSubArts)
      ? Array.from(new Set(parsed.equippedSubArts.filter((id): id is ArtId => isValidArt(id) && ARTS_DATA[id].slot === "sub" && Boolean(learnedArts[id])))).slice(0, 4)
      : [...fallback.equippedSubArts];

    const equippedPassives = Array.isArray(parsed.equippedPassives)
      ? Array.from(new Set(parsed.equippedPassives.filter((id): id is ArtId => isValidArt(id) && ARTS_DATA[id].slot === "passive" && Boolean(learnedArts[id])))).slice(0, 3)
      : [...fallback.equippedPassives];

    const equippedGear: Partial<Record<EquipSlot, EquipmentItem>> =
      parsed.equippedGear && typeof parsed.equippedGear === "object"
        ? { ...parsed.equippedGear }
        : createStarterGear();

    const inventory = Array.isArray(parsed.inventory)
      ? parsed.inventory.filter((x): x is EquipmentItem => Boolean(x && typeof x.uid === "string" && x.slot)).slice(0, MAX_INVENTORY)
      : [];

    const equipEnhanceLevels = createDefaultEnhanceLevels();
    if (parsed.equipEnhanceLevels && typeof parsed.equipEnhanceLevels === "object") {
      for (const slot of EQUIP_SLOTS) {
        const raw = Number((parsed.equipEnhanceLevels as Record<string, unknown>)[slot] ?? 0);
        equipEnhanceLevels[slot] = Number.isFinite(raw) ? Math.max(0, Math.min(20, Math.floor(raw))) : 0;
      }
    }

    const maxSecretWave = createDefaultMaxSecretWave();
    if (parsed.maxSecretWave && typeof parsed.maxSecretWave === "object") {
      for (const sid of SECRET_REALM_IDS) {
        const raw = Number((parsed.maxSecretWave as Record<string, unknown>)[sid] ?? 0);
        maxSecretWave[sid] = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      }
    }

    const unlockedTreasures: Partial<Record<TreasureId, number>> = { sword_box: 1 };
    if (parsed.unlockedTreasures && typeof parsed.unlockedTreasures === "object") {
      for (const [k, v] of Object.entries(parsed.unlockedTreasures)) {
        if (isValidTreasure(k)) {
          unlockedTreasures[k] = Math.max(1, Math.min(5, Math.floor(Number(v) || 1)));
        }
      }
    }

    const rawEqT = Array.isArray(parsed.equippedTreasures) ? parsed.equippedTreasures : ["sword_box", null];
    const t0: TreasureId | null = isValidTreasure(rawEqT[0]) && unlockedTreasures[rawEqT[0]] ? rawEqT[0] : "sword_box";
    const t1: TreasureId | null =
      isValidTreasure(rawEqT[1]) && unlockedTreasures[rawEqT[1]] && rawEqT[1] !== t0 ? rawEqT[1] : null;

    const unlockedRelics: RelicId[] = Array.isArray(parsed.unlockedRelics)
      ? Array.from(new Set(parsed.unlockedRelics.filter((x): x is RelicId => isRelicId(x))))
      : [];
    const selectedRelic: RelicId | null =
      isRelicId(parsed.selectedRelic) && unlockedRelics.includes(parsed.selectedRelic)
        ? parsed.selectedRelic
        : null;

    const rawMaxCal = Number(parsed.maxCalamity ?? 1);
    const maxCalamity = Number.isFinite(rawMaxCal) ? Math.max(1, Math.min(9, Math.floor(rawMaxCal))) : 1;
    const rawCal = Number(parsed.calamityLevel ?? 0);
    const calamityLevel = Number.isFinite(rawCal) ? Math.max(0, Math.min(maxCalamity, Math.floor(rawCal))) : 0;
    const rawSouls = Number(parsed.swordSouls ?? fallback.swordSouls);
    const swordSouls = Number.isFinite(rawSouls) ? Math.max(0, Math.floor(rawSouls)) : fallback.swordSouls;

    const autoSalvage: AutoSalvageRarity =
      parsed.autoSalvageMaxRarity === "common" ||
      parsed.autoSalvageMaxRarity === "spirit" ||
      parsed.autoSalvageMaxRarity === "treasure"
        ? parsed.autoSalvageMaxRarity
        : "none";

    return {
      swordSouls,
      selectedStage,
      unlockedStages,
      selectedMainArt,
      selectedRoot,
      rootLevels,
      meridianLevels,
      unlockedRelics,
      selectedRelic,
      calamityLevel,
      maxCalamity,
      unlockedFusions: Array.isArray(parsed.unlockedFusions)
        ? Array.from(new Set(parsed.unlockedFusions.filter((x): x is FusionId => typeof x === "string") as FusionId[]))
        : [],
      unlockedRealms,
      records: Array.isArray(parsed.records)
        ? parsed.records
            .filter(
              (r): r is VerdictRecord =>
                Boolean(r && typeof r === "object" && Array.isArray((r as VerdictRecord).poem))
            )
            .slice(0, MAX_RECORDS)
        : [],
      muted: Boolean(parsed.muted),
      paceMode: parsed.paceMode === "condensed" ? "condensed" : "standard",
      difficulty: isValidDifficulty(parsed.difficulty) ? parsed.difficulty : "normal",
      playerLevel: Math.max(1, Math.min(100, Math.floor(Number(parsed.playerLevel ?? 1) || 1))),
      playerXp: Math.max(0, Math.floor(Number(parsed.playerXp ?? 0) || 0)),
      rpgRealmIndex: Math.max(0, Math.min(RPG_REALMS_DATA.length - 1, Math.floor(Number(parsed.rpgRealmIndex ?? 0) || 0))),
      clearedChapters,
      runMode: parsed.runMode === "secret_realm" ? "secret_realm" : "campaign",
      selectedSecretRealm: isValidSecretRealm(parsed.selectedSecretRealm) ? parsed.selectedSecretRealm : "beast_blood_pool",
      secretRealmTier: Math.max(1, Math.min(10, Math.floor(Number(parsed.secretRealmTier ?? 1) || 1))),
      maxSecretWave,
      refineIron: Math.max(0, Math.floor(Number(parsed.refineIron ?? fallback.refineIron) || 0)),
      breakthroughPills: Math.max(0, Math.floor(Number(parsed.breakthroughPills ?? fallback.breakthroughPills) || 0)),
      daoPoints: Math.max(0, Math.floor(Number(parsed.daoPoints ?? fallback.daoPoints) || 0)),
      treasureEssence: Math.max(0, Math.floor(Number(parsed.treasureEssence ?? fallback.treasureEssence) || 0)),
      learnedArts,
      equippedSubArts,
      equippedPassives,
      equippedGear,
      inventory,
      equipEnhanceLevels,
      autoSalvageMaxRarity: autoSalvage,
      unlockedTreasures,
      equippedTreasures: [t0, t1],
      // v6.0 Town, Quest & Camera persistence
      activeQuestId:
        parsed.activeQuestId === null
          ? null
          : typeof parsed.activeQuestId === "string" && getQuestById(parsed.activeQuestId)
            ? parsed.activeQuestId
            : "q01_mortal_oath",
      questAccepted: parsed.questAccepted !== false,
      questProgress:
        parsed.questProgress && typeof parsed.questProgress === "object"
          ? Object.fromEntries(
              Object.entries(parsed.questProgress).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v)))])
            )
          : {},
      completedQuests: Array.isArray(parsed.completedQuests)
        ? Array.from(new Set(parsed.completedQuests.filter((id): id is string => typeof id === "string")))
        : [],
      cameraPitchMode:
        parsed.cameraPitchMode === "diablo" || parsed.cameraPitchMode === "tactical"
          ? parsed.cameraPitchMode
          : "scroll",
      cameraZoom:
        Number.isFinite(Number(parsed.cameraZoom))
          ? Math.max(0.72, Math.min(1.48, Number(parsed.cameraZoom)))
          : 1.0,
      qualityPreset:
        parsed.qualityPreset === "performance" || parsed.qualityPreset === "ultra"
          ? parsed.qualityPreset
          : "balanced",
    };
  }

  load(): SaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return this.sanitizeSave(parsed);
    } catch {
      return fallback;
    }
  }

  /**
   * Queue a persist. Many gameplay events (every XP orb, loot pickup, quest tick) call this,
   * so writes are coalesced into one localStorage write per ~350ms instead of per event.
   */
  save(): void {
    if (this.saveTimer !== 0) return;
    if (typeof window === "undefined") return;
    this.ensureFlushHooks();
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = 0;
      this.writeNow();
    }, 350);
  }

  /** Persist immediately if a write is pending (tab hidden / page closing). */
  flush(): void {
    if (this.saveTimer === 0) return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    this.writeNow();
  }

  private writeNow(): void {
    try {
      // Storage wiped externally after we wrote this session (e.g. site data cleared): don't resurrect it
      if (this.wroteOnce && window.localStorage.getItem(STORAGE_KEY) === null) return;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      this.wroteOnce = true;
    } catch {
      // Ignore storage quota or sandbox denial
    }
  }

  private ensureFlushHooks(): void {
    if (this.flushHooked) return;
    this.flushHooked = true;
    const onHide = () => this.flush();
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onHide);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.flush();
    });
  }

  exportSaveCode(): string {
    return `CSC5:${utf8ToBase64(JSON.stringify(this.data))}`;
  }

  importSaveCode(raw: string): boolean {
    try {
      const trimmed = raw.trim();
      if (!trimmed.startsWith("CSC5:")) return false;
      const decoded = base64ToUtf8(trimmed.slice(5));
      const parsed = JSON.parse(decoded) as Partial<SaveData>;
      this.data = this.sanitizeSave(parsed);
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  addSouls(amount: number): void {
    this.data.swordSouls = Math.max(0, this.data.swordSouls + Math.floor(amount));
    this.save();
  }

  addCurrency(kind: "stones" | "iron" | "pills" | "dao" | "essence", amount: number): void {
    const n = Math.floor(amount);
    if (kind === "stones") this.data.swordSouls = Math.max(0, this.data.swordSouls + n);
    else if (kind === "iron") this.data.refineIron = Math.max(0, this.data.refineIron + n);
    else if (kind === "pills") this.data.breakthroughPills = Math.max(0, this.data.breakthroughPills + n);
    else if (kind === "dao") this.data.daoPoints = Math.max(0, this.data.daoPoints + n);
    else if (kind === "essence") this.data.treasureEssence = Math.max(0, this.data.treasureEssence + n);
    this.save();
  }

  setDifficulty(difficulty: DifficultyId): void {
    this.data.difficulty = difficulty;
    this.save();
  }

  setRunMode(mode: "campaign" | "secret_realm"): void {
    this.data.runMode = mode;
    this.save();
  }

  selectSecretRealm(id: SecretRealmId): void {
    this.data.selectedSecretRealm = id;
    this.data.runMode = "secret_realm";
    this.save();
  }

  setSecretRealmTier(tier: number): void {
    this.data.secretRealmTier = Math.max(1, Math.min(10, Math.floor(tier)));
    this.save();
  }

  recordSecretWave(id: SecretRealmId, wave: number): void {
    if (wave > (this.data.maxSecretWave[id] ?? 0)) {
      this.data.maxSecretWave[id] = wave;
      this.save();
    }
  }

  addXp(amount: number): { levelsGained: number; hitRealmCap: boolean } {
    if (amount <= 0) return { levelsGained: 0, hitRealmCap: false };
    const realm = RPG_REALMS_DATA[this.data.rpgRealmIndex] ?? RPG_REALMS_DATA[0];
    const cap = realm.levelCap;
    let gained = 0;
    let hitCap = false;

    this.data.playerXp += amount;
    while (this.data.playerLevel < cap) {
      const need = rpgXpForLevel(this.data.playerLevel);
      if (this.data.playerXp >= need) {
        this.data.playerXp -= need;
        this.data.playerLevel += 1;
        this.data.daoPoints += 1;
        gained += 1;
      } else {
        break;
      }
    }

    if (this.data.playerLevel >= cap && this.data.rpgRealmIndex < RPG_REALMS_DATA.length - 1) {
      const needAtCap = rpgXpForLevel(cap);
      if (this.data.playerXp >= needAtCap) {
        this.data.playerXp = needAtCap;
        hitCap = true;
      }
    } else if (this.data.playerLevel >= 100) {
      this.data.playerXp = 0;
    }

    this.save();
    return { levelsGained: gained, hitRealmCap: hitCap };
  }

  completeRealmBreakthrough(spendPills: boolean): boolean {
    const curIdx = this.data.rpgRealmIndex;
    if (curIdx >= RPG_REALMS_DATA.length - 1) return false;
    const nextRealm = RPG_REALMS_DATA[curIdx + 1];
    if (spendPills) {
      if (this.data.breakthroughPills < nextRealm.pillCost) return false;
      this.data.breakthroughPills -= nextRealm.pillCost;
    }
    this.data.rpgRealmIndex = curIdx + 1;
    // Grant 2 bonus dao points on realm ascension
    this.data.daoPoints += 2;
    this.save();
    return true;
  }

  setMuted(muted: boolean): void {
    this.data.muted = muted;
    this.save();
  }

  setPaceMode(mode: PaceMode): void {
    this.data.paceMode = mode;
    this.save();
  }

  selectStage(stage: StageId): boolean {
    if (!this.data.unlockedStages.includes(stage)) return false;
    this.data.selectedStage = stage;
    this.save();
    return true;
  }

  unlockStage(stage: StageId, cost = 0): boolean {
    if (this.data.unlockedStages.includes(stage)) {
      this.data.selectedStage = stage;
      this.save();
      return true;
    }
    if (this.data.swordSouls < cost) return false;
    this.data.swordSouls -= cost;
    this.data.unlockedStages.push(stage);
    this.data.selectedStage = stage;
    this.save();
    return true;
  }

  markChapterCleared(stageId: StageId): {
    firstClear: boolean;
    rewardText: string;
    nextStageId: StageId | null;
  } {
    const chapter = getChapterByStage(stageId);
    const nextStageId = getNextChapterStage(stageId);
    if (nextStageId && !this.data.unlockedStages.includes(nextStageId)) {
      this.data.unlockedStages.push(nextStageId);
    }
    const alreadyCleared = this.data.clearedChapters.includes(stageId);
    if (alreadyCleared) {
      this.save();
      return { firstClear: false, rewardText: "", nextStageId };
    }

    this.data.clearedChapters.push(stageId);
    const parts: string[] = [];
    this.data.swordSouls += chapter.firstClearStones;
    this.data.refineIron += chapter.firstClearIron;
    this.data.breakthroughPills += chapter.firstClearPills;
    parts.push(`灵石+${chapter.firstClearStones}`, `玄铁+${chapter.firstClearIron}`, `破境丹+${chapter.firstClearPills}`);

    if (chapter.firstClearTreasure) {
      const res = this.unlockOrStarUpTreasure(chapter.firstClearTreasure, true);
      const tName = TREASURES_DATA[chapter.firstClearTreasure].name;
      parts.push(res.isNew ? `法宝「${tName}」` : `灵粹+${res.essenceGained}`);
    }
    if (chapter.firstClearArt) {
      if (!this.data.learnedArts[chapter.firstClearArt]) {
        this.data.learnedArts[chapter.firstClearArt] = 1;
        parts.push(`秘籍「${ARTS_DATA[chapter.firstClearArt].name}」`);
      } else {
        this.data.daoPoints += 1;
        parts.push(`悟道点+1`);
      }
    }

    this.save();
    return { firstClear: true, rewardText: parts.join(" · "), nextStageId };
  }

  addEquipmentToBag(item: EquipmentItem): { autoSalvaged: boolean; stones: number; iron: number } {
    const meta = EQUIP_RARITY_META[item.rarity];
    if (shouldAutoSalvage(item.rarity, this.data.autoSalvageMaxRarity) || this.data.inventory.length >= MAX_INVENTORY) {
      this.data.swordSouls += meta.salvageStones;
      this.data.refineIron += meta.salvageIron;
      this.save();
      return { autoSalvaged: true, stones: meta.salvageStones, iron: meta.salvageIron };
    }
    this.data.inventory.unshift(item);
    this.save();
    return { autoSalvaged: false, stones: 0, iron: 0 };
  }

  equipItem(uid: string): boolean {
    const idx = this.data.inventory.findIndex((x) => x.uid === uid);
    if (idx < 0) return false;
    const item = this.data.inventory[idx];
    const prev = this.data.equippedGear[item.slot];
    this.data.inventory.splice(idx, 1);
    if (prev) {
      this.data.inventory.unshift(prev);
    }
    this.data.equippedGear[item.slot] = item;
    this.save();
    return true;
  }

  equipBestAll(): number {
    let swapped = 0;
    for (const slot of EQUIP_SLOTS) {
      let bestIdx = -1;
      let bestScore = this.data.equippedGear[slot]?.score ?? -1;
      for (let i = 0; i < this.data.inventory.length; i++) {
        const it = this.data.inventory[i];
        if (it.slot === slot && it.score > bestScore) {
          bestScore = it.score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        this.equipItem(this.data.inventory[bestIdx].uid);
        swapped += 1;
      }
    }
    return swapped;
  }

  salvageItem(uid: string): { stones: number; iron: number } {
    const idx = this.data.inventory.findIndex((x) => x.uid === uid);
    if (idx < 0) return { stones: 0, iron: 0 };
    const [item] = this.data.inventory.splice(idx, 1);
    const meta = EQUIP_RARITY_META[item.rarity];
    this.data.swordSouls += meta.salvageStones;
    this.data.refineIron += meta.salvageIron;
    this.save();
    return { stones: meta.salvageStones, iron: meta.salvageIron };
  }

  salvageByMaxRarity(maxRarity: "common" | "spirit" | "treasure"): { count: number; stones: number; iron: number } {
    let count = 0;
    let stones = 0;
    let iron = 0;
    const cap = rarityRank(maxRarity);
    const kept: EquipmentItem[] = [];
    for (const item of this.data.inventory) {
      if (rarityRank(item.rarity) <= cap) {
        const meta = EQUIP_RARITY_META[item.rarity];
        count += 1;
        stones += meta.salvageStones;
        iron += meta.salvageIron;
      } else {
        kept.push(item);
      }
    }
    this.data.inventory = kept;
    this.data.swordSouls += stones;
    this.data.refineIron += iron;
    this.save();
    return { count, stones, iron };
  }

  setAutoSalvage(rarity: AutoSalvageRarity): void {
    this.data.autoSalvageMaxRarity = rarity;
    this.save();
  }

  enhanceSlot(slot: EquipSlot): boolean {
    const cur = this.data.equipEnhanceLevels[slot] ?? 0;
    if (cur >= 20) return false;
    const cost = getEnhanceCost(slot, cur);
    if (this.data.swordSouls < cost.stones || this.data.refineIron < cost.iron) return false;
    this.data.swordSouls -= cost.stones;
    this.data.refineIron -= cost.iron;
    this.data.equipEnhanceLevels[slot] = cur + 1;
    this.recordQuestEvent("enhance_any", 1);
    this.save();
    return true;
  }

  reforgeEquippedSlot(slot: EquipSlot): boolean {
    const item = this.data.equippedGear[slot];
    if (!item) return false;
    const cost = getReforgeCost(item);
    if (this.data.swordSouls < cost.stones || this.data.refineIron < cost.iron) return false;
    this.data.swordSouls -= cost.stones;
    this.data.refineIron -= cost.iron;
    item.affixes = rollAffixes(item.rarity, item.level, item.slot);
    item.score = Math.round(
      (item.baseAtk * 12 + item.baseHp * 1.4 + item.baseDef * 8 +
        item.affixes.reduce((s, af) => s + (af.type === "doubleCleave" ? 200 : af.type === "extraOrbitSword" ? 160 : af.value * 900), 0)) *
        (0.95 + rarityRank(item.rarity) * 0.08)
    );
    this.save();
    return true;
  }

  selectMainArt(artId: ArtId): boolean {
    if (!isMainArtId(artId)) return false;
    if (!this.data.learnedArts[artId]) {
      this.data.learnedArts[artId] = 1;
    }
    this.data.selectedMainArt = artId;
    this.save();
    return true;
  }

  learnOrUnlockArt(artId: ArtId, freeFromTome = false): { isNew: boolean; ok: boolean } {
    if (this.data.learnedArts[artId]) {
      if (freeFromTome) {
        this.data.swordSouls += 45;
        this.save();
      }
      return { isNew: false, ok: true };
    }
    if (!freeFromTome) {
      const def = ARTS_DATA[artId];
      const stoneCost = def.slot === "main" ? 60 : 80;
      if (this.data.daoPoints < 1 || this.data.swordSouls < stoneCost) {
        return { isNew: false, ok: false };
      }
      this.data.daoPoints -= 1;
      this.data.swordSouls -= stoneCost;
    }
    this.data.learnedArts[artId] = 1;
    // Auto-equip if there is an empty slot!
    const slot = ARTS_DATA[artId].slot;
    if (slot === "sub" && this.data.equippedSubArts.length < 4 && !this.data.equippedSubArts.includes(artId)) {
      this.data.equippedSubArts.push(artId);
    } else if (slot === "passive" && this.data.equippedPassives.length < 3 && !this.data.equippedPassives.includes(artId)) {
      this.data.equippedPassives.push(artId);
    }
    this.save();
    return { isNew: true, ok: true };
  }

  upgradeArt(artId: ArtId): boolean {
    const cur = this.data.learnedArts[artId] ?? 0;
    const def = ARTS_DATA[artId];
    if (cur <= 0 || cur >= def.maxLevel) return false;
    const stoneCost = cur * 65 + 40;
    if (this.data.daoPoints < 1 || this.data.swordSouls < stoneCost) return false;
    this.data.daoPoints -= 1;
    this.data.swordSouls -= stoneCost;
    this.data.learnedArts[artId] = cur + 1;
    this.save();
    return true;
  }

  toggleEquipArt(artId: ArtId): boolean {
    if (!this.data.learnedArts[artId]) return false;
    const slot = ARTS_DATA[artId].slot;
    if (slot === "main") {
      this.data.selectedMainArt = artId;
      this.save();
      return true;
    }
    const arr = slot === "sub" ? this.data.equippedSubArts : this.data.equippedPassives;
    const max = slot === "sub" ? 4 : 3;
    const idx = arr.indexOf(artId);
    if (idx >= 0) {
      arr.splice(idx, 1);
    } else {
      if (arr.length >= max) arr.shift();
      arr.push(artId);
    }
    this.save();
    return true;
  }

  unlockOrStarUpTreasure(id: TreasureId, fromDrop = false): { isNew: boolean; essenceGained: number } {
    if (!this.data.unlockedTreasures[id]) {
      this.data.unlockedTreasures[id] = 1;
      if (!this.data.equippedTreasures[0]) this.data.equippedTreasures[0] = id;
      else if (!this.data.equippedTreasures[1] && this.data.equippedTreasures[0] !== id) this.data.equippedTreasures[1] = id;
      this.save();
      return { isNew: true, essenceGained: 0 };
    }
    if (fromDrop) {
      this.data.treasureEssence += 3;
      this.save();
      return { isNew: false, essenceGained: 3 };
    }
    return { isNew: false, essenceGained: 0 };
  }

  refineTreasure(id: TreasureId): boolean {
    const cur = this.data.unlockedTreasures[id] ?? 0;
    if (cur <= 0 || cur >= 5) return false;
    const cost = getTreasureRefineCost(cur);
    if (this.data.treasureEssence < cost.essence || this.data.swordSouls < cost.stones) return false;
    this.data.treasureEssence -= cost.essence;
    this.data.swordSouls -= cost.stones;
    this.data.unlockedTreasures[id] = cur + 1;
    this.save();
    return true;
  }

  equipTreasure(id: TreasureId, slotIdx: 0 | 1): boolean {
    if (!this.data.unlockedTreasures[id]) return false;
    const otherIdx: 0 | 1 = slotIdx === 0 ? 1 : 0;
    if (this.data.equippedTreasures[otherIdx] === id) {
      this.data.equippedTreasures[otherIdx] = this.data.equippedTreasures[slotIdx];
    }
    this.data.equippedTreasures[slotIdx] = id;
    this.save();
    return true;
  }

  selectRoot(root: RootId): boolean {
    if (this.data.rootLevels[root] <= 0) return false;
    this.data.selectedRoot = root;
    this.save();
    return true;
  }

  upgradeRoot(root: RootId, costs: number[]): boolean {
    const cur = this.data.rootLevels[root];
    if (cur >= costs.length) return false;
    const cost = costs[cur];
    if (this.data.swordSouls < cost) return false;
    this.data.swordSouls -= cost;
    this.data.rootLevels[root] = cur + 1;
    if (this.data.rootLevels[this.data.selectedRoot] <= 0) {
      this.data.selectedRoot = root;
    }
    this.save();
    return true;
  }

  upgradeMeridian(id: MeridianId): boolean {
    const def = getMeridianDef(id);
    const cur = this.data.meridianLevels[id] ?? 0;
    if (cur >= def.maxLevel) return false;
    const cost = def.costs[cur];
    if (this.data.swordSouls < cost) return false;
    this.data.swordSouls -= cost;
    this.data.meridianLevels[id] = cur + 1;
    this.save();
    return true;
  }

  resetMeridians(): number {
    let refund = 0;
    for (const mid of MERIDIAN_IDS) {
      const def = getMeridianDef(mid);
      const lv = Math.max(0, Math.min(def.maxLevel, this.data.meridianLevels[mid] ?? 0));
      for (let i = 0; i < lv; i++) {
        refund += def.costs[i] ?? 0;
      }
      this.data.meridianLevels[mid] = 0;
    }
    if (refund > 0) {
      this.data.swordSouls += refund;
    }
    this.save();
    return refund;
  }

  unlockRelic(id: RelicId, cost: number): boolean {
    if (this.data.unlockedRelics.includes(id)) {
      this.data.selectedRelic = this.data.selectedRelic === id ? null : id;
      this.save();
      return true;
    }
    if (this.data.swordSouls < cost) return false;
    this.data.swordSouls -= cost;
    this.data.unlockedRelics.push(id);
    this.data.selectedRelic = id;
    this.save();
    return true;
  }

  selectRelic(id: RelicId | null): boolean {
    if (id !== null && !this.data.unlockedRelics.includes(id)) return false;
    this.data.selectedRelic = id;
    this.save();
    return true;
  }

  setCalamityLevel(level: number): void {
    this.data.calamityLevel = Math.max(0, Math.min(this.data.maxCalamity, Math.floor(level)));
    this.save();
  }

  unlockFusion(id: FusionId): void {
    if (!this.data.unlockedFusions.includes(id)) {
      this.data.unlockedFusions.push(id);
      this.save();
    }
  }

  unlockRealm(id: RealmId): void {
    if (!this.data.unlockedRealms.includes(id)) {
      this.data.unlockedRealms.push(id);
    }
    this.save();
  }

  /**
   * Debug/Showcase helper: jump character cleanly to God-Realm Lv.100 or any target level with fitting gear.
   */
  debugSetRpgProfile(opts: {
    level?: number;
    realmIndex?: number;
    unlockAllChapters?: boolean;
    grantAllArts?: boolean;
    grantAllTreasures?: boolean;
    grantSampleGear?: boolean;
  }): void {
    if (opts.realmIndex !== undefined) {
      this.data.rpgRealmIndex = Math.max(0, Math.min(RPG_REALMS_DATA.length - 1, opts.realmIndex));
    }
    if (opts.level !== undefined) {
      this.data.playerLevel = Math.max(1, Math.min(100, opts.level));
      this.data.playerXp = 0;
    }
    if (opts.unlockAllChapters) {
      this.data.unlockedStages = [...STAGE_IDS];
      this.data.clearedChapters = CAMPAIGN_CHAPTERS.map((c) => c.stageId);
    }
    if (opts.grantAllArts) {
      for (const id of Object.keys(ARTS_DATA) as ArtId[]) {
        this.data.learnedArts[id] = 5;
      }
      this.data.equippedSubArts = ["sword_rain", "shadow_split", "bagua_seal", "purple_palm_thunder"];
      this.data.equippedPassives = ["sword_heart", "breath_harmony", "qiankun_mind"];
    }
    if (opts.grantAllTreasures) {
      for (const tid of TREASURE_IDS) {
        this.data.unlockedTreasures[tid] = Math.max(this.data.unlockedTreasures[tid] ?? 0, 3);
      }
      this.data.equippedTreasures = ["zhuxian_scroll", "hongmeng_pagoda"];
    }
    if (opts.grantSampleGear) {
      const lv = this.data.playerLevel;
      for (const slot of EQUIP_SLOTS) {
        const g = generateEquipmentDrop(lv, 1.5, { guaranteedMin: lv >= 70 ? "divine" : "epic", forcedSlot: slot });
        g.uid = nextEquipUid();
        this.data.equippedGear[slot] = g;
      }
      for (let i = 0; i < 6; i++) {
        this.data.inventory.push(generateEquipmentDrop(lv, 0.8, { guaranteedMin: i < 2 ? "immortal" : "spirit" }));
      }
    }
    this.save();
  }

  // ====== v6.0 Camera & Main Story Quest Chain ======
  setCameraPitchMode(mode: CameraPitchMode): void {
    this.data.cameraPitchMode = mode;
    this.save();
  }

  setCameraZoom(zoom: number): void {
    this.data.cameraZoom = Math.max(0.72, Math.min(1.48, Number(zoom.toFixed(2))));
    this.save();
  }

  setQualityPreset(preset: QualityPreset): void {
    this.data.qualityPreset = preset;
    this.save();
  }

  getQuestObjectiveProgress(obj: QuestObjective): number {
    const prog = this.data.questProgress ?? {};
    if (obj.type === "clear_stage" && obj.stageId) {
      return this.data.clearedChapters.includes(obj.stageId) ? obj.target : 0;
    }
    if (obj.type === "reach_realm" && obj.realmIndex !== undefined) {
      return this.data.rpgRealmIndex >= obj.realmIndex ? obj.target : 0;
    }
    if (obj.type === "enhance_any") {
      const anyEnh = Object.values(this.data.equipEnhanceLevels).some((lv) => lv > 0);
      return anyEnh ? obj.target : prog[obj.id] ?? 0;
    }
    if (obj.type === "secret_realm_run") {
      const anyWave = Object.values(this.data.maxSecretWave).some((w) => w > 0);
      return Math.max(anyWave ? 1 : 0, prog[obj.id] ?? 0);
    }
    return prog[obj.id] ?? 0;
  }

  isActiveQuestReady(): boolean {
    const q = getQuestById(this.data.activeQuestId ?? null);
    if (!q) return false;
    return q.objectives.every((obj) => this.getQuestObjectiveProgress(obj) >= obj.target);
  }

  recordQuestEvent(type: QuestObjectiveType, amount = 1): boolean {
    const q = getQuestById(this.data.activeQuestId ?? null);
    if (!q) return false;
    const wasReady = this.isActiveQuestReady();
    if (!this.data.questProgress) this.data.questProgress = {};
    let changed = false;
    for (const obj of q.objectives) {
      if (obj.type !== type) continue;
      if (type === "clear_stage" || type === "reach_realm") continue;
      const cur = this.data.questProgress[obj.id] ?? 0;
      if (cur < obj.target) {
        this.data.questProgress[obj.id] = Math.min(obj.target, cur + amount);
        changed = true;
      }
    }
    if (changed) this.save();
    return !wasReady && this.isActiveQuestReady();
  }

  claimActiveQuestReward(): { ok: boolean; rewardText: string; nextQuestTitle: string | null } {
    const q = getQuestById(this.data.activeQuestId ?? null);
    if (!q || !this.isActiveQuestReady()) {
      return { ok: false, rewardText: "", nextQuestTitle: null };
    }
    const r = q.rewards;
    const parts: string[] = [];
    if (r.stones > 0) {
      this.data.swordSouls += r.stones;
      parts.push(`灵石+${r.stones}`);
    }
    if (r.iron > 0) {
      this.data.refineIron += r.iron;
      parts.push(`玄铁+${r.iron}`);
    }
    if (r.pills > 0) {
      this.data.breakthroughPills += r.pills;
      parts.push(`破境丹+${r.pills}`);
    }
    if (r.dao > 0) {
      this.data.daoPoints += r.dao;
      parts.push(`悟道点+${r.dao}`);
    }
    if (r.essence && r.essence > 0) {
      this.data.treasureEssence += r.essence;
      parts.push(`灵粹+${r.essence}`);
    }
    if (r.equipRarity) {
      const item = generateEquipmentDrop(Math.max(this.data.playerLevel, q.recLevel), 1.0, {
        guaranteedMin: r.equipRarity,
      });
      this.addEquipmentToBag(item);
      parts.push(`【${EQUIP_RARITY_META[item.rarity].name}】${item.name}`);
    }

    if (!this.data.completedQuests) this.data.completedQuests = [];
    if (!this.data.completedQuests.includes(q.id)) {
      this.data.completedQuests.push(q.id);
    }
    const nextId = getNextQuestId(q.id);
    this.data.activeQuestId = nextId;
    this.data.questAccepted = true;
    this.data.questProgress = {};
    this.save();
    const nextQ = getQuestById(nextId);
    return { ok: true, rewardText: parts.join(" · "), nextQuestTitle: nextQ?.title ?? null };
  }

  recordRun(record: VerdictRecord): void {
    this.data.swordSouls = Math.max(0, this.data.swordSouls + Math.floor(record.soulsEarned));
    if (record.outcome === "victory") {
      const nextUnlock = (record.calamityLevel ?? this.data.calamityLevel) + 1;
      this.data.maxCalamity = Math.min(9, Math.max(this.data.maxCalamity, nextUnlock));
    }
    this.data.records.unshift(record);
    if (this.data.records.length > MAX_RECORDS) {
      this.data.records.length = MAX_RECORDS;
    }
    this.save();
  }
}
