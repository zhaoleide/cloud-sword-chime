import { isMainArtId, isRelicId } from "../data/artsData";
import { STAGE_IDS } from "../data/stagesData";
import type { ArtId, FusionId, PaceMode, RealmId, RelicId, RootId, SaveData, StageId, VerdictRecord } from "../types";

const STORAGE_KEY = "cloud_sword_chime_save_v1";
const MAX_RECORDS = 30;

export function createDefaultSave(): SaveData {
  return {
    swordSouls: 60, // Gentle initial gift so first cave visit feels welcoming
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
    unlockedRelics: [],
    selectedRelic: null,
    calamityLevel: 0,
    maxCalamity: 1,
    unlockedFusions: [],
    unlockedRealms: ["qi"],
    records: [],
    muted: false,
    paceMode: "standard",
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

export class SaveSystem {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  get snapshot(): SaveData {
    return this.data;
  }

  load(): SaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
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
      // Automatically unlock stages earned by previous realm breakthroughs
      if (unlockedRealms.includes("foundation")) unlockedStagesSet.add("bamboo");
      if (unlockedRealms.includes("core")) unlockedStagesSet.add("sword_tomb");
      if (unlockedRealms.includes("nascent") || unlockedRealms.includes("ascension")) {
        unlockedStagesSet.add("frost_abyss");
      }
      const unlockedStages = Array.from(unlockedStagesSet);
      const selectedStage =
        isValidStage(parsed.selectedStage) && unlockedStagesSet.has(parsed.selectedStage)
          ? parsed.selectedStage
          : "terrace";

      const selectedMainArt: ArtId = isMainArtId(parsed.selectedMainArt)
        ? parsed.selectedMainArt
        : "taibai_sword";

      const unlockedRelics: RelicId[] = Array.isArray(parsed.unlockedRelics)
        ? Array.from(new Set(parsed.unlockedRelics.filter((x): x is RelicId => isRelicId(x))))
        : [];
      const selectedRelic: RelicId | null =
        isRelicId(parsed.selectedRelic) && unlockedRelics.includes(parsed.selectedRelic)
          ? parsed.selectedRelic
          : null;
      const maxCalamity = Math.max(1, Math.min(9, Math.floor(Number(parsed.maxCalamity ?? 1) || 1)));
      const calamityLevel = Math.max(0, Math.min(maxCalamity, Math.floor(Number(parsed.calamityLevel ?? 0) || 0)));

      return {
        swordSouls: Math.max(0, Math.floor(Number(parsed.swordSouls ?? fallback.swordSouls) || 0)),
        selectedStage,
        unlockedStages,
        selectedMainArt,
        selectedRoot,
        rootLevels,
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
      };
    } catch {
      return fallback;
    }
  }

  save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or sandbox denial
    }
  }

  addSouls(amount: number): void {
    this.data.swordSouls = Math.max(0, this.data.swordSouls + Math.floor(amount));
    this.save();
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

  unlockStage(stage: StageId, cost: number): boolean {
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

  selectMainArt(artId: ArtId): boolean {
    if (!isMainArtId(artId)) return false;
    this.data.selectedMainArt = artId;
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
    // Auto-unlock corresponding stages on realm breakthroughs
    if (id === "foundation" && !this.data.unlockedStages.includes("bamboo")) {
      this.data.unlockedStages.push("bamboo");
    } else if (id === "core" && !this.data.unlockedStages.includes("sword_tomb")) {
      this.data.unlockedStages.push("sword_tomb");
    } else if (id === "nascent" || id === "ascension") {
      if (!this.data.unlockedStages.includes("frost_abyss")) {
        this.data.unlockedStages.push("frost_abyss");
      }
    }
    this.save();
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
