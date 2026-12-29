import {
  ARTS_DATA,
  computeCultivationBonuses,
  FUSION_RECIPES,
  IMMORTAL_FORM_NAMES,
  MAIN_ART_IDS,
  MERIDIANS_DATA,
  PASSIVE_ART_IDS,
  RELICS_DATA,
  ROOTS_DATA,
  SCHOOL_META,
  SUB_ART_IDS,
} from "../data/artsData";
import {
  computeRpgFormTier,
  computeRpgPlayerStats,
  DIFFICULTIES_DATA,
  DIFFICULTY_IDS,
  EQUIP_RARITY_META,
  EQUIP_SLOT_META,
  EQUIP_SLOTS,
  getChapterByStage,
  getEnhanceCost,
  getReforgeCost,
  getSecretTierDef,
  getTreasureRefineCost,
  RPG_REALMS_DATA,
  rpgXpForLevel,
  SECRET_REALM_IDS,
  SECRET_REALM_TIERS,
  SECRET_REALMS_DATA,
  TREASURE_IDS,
  TREASURES_DATA,
} from "../data/rpgData";
import { getStageDef, STAGES_DATA, WORLD_TIERS } from "../data/stagesData";
import type {
  ArtId,
  AutoSalvageRarity,
  DifficultyId,
  EquipSlot,
  EquipmentItem,
  MeridianId,
  RelicId,
  RootId,
  SaveData,
  SecretRealmId,
  StageId,
  TreasureId,
  WorldTier,
} from "../types";
import { type EquipIconId, formatDamageNum, renderSkillIcon } from "./skillIcons";

type CaveTab = "campaign" | "secret_realms" | "equipment" | "skills" | "treasures" | "cultivation";
type CultSubTab = "meridians" | "roots" | "records";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getEquippedArtLevel(save: SaveData, id: ArtId): number {
  const def = ARTS_DATA[id];
  if (def.slot === "main") {
    return save.selectedMainArt === id ? save.learnedArts[id] ?? 1 : 0;
  }
  if (def.slot === "sub") {
    return save.equippedSubArts.includes(id) ? save.learnedArts[id] ?? 0 : 0;
  }
  return save.equippedPassives.includes(id) ? save.learnedArts[id] ?? 0 : 0;
}

function isFusionActiveForSave(
  save: SaveData,
  reqMainOrSub: ArtId | ArtId[],
  reqPartner: ArtId
): boolean {
  const check = (req: ArtId | ArtId[]): boolean => {
    const ids = Array.isArray(req) ? req : [req];
    return ids.some((id) => getEquippedArtLevel(save, id) >= ARTS_DATA[id].maxLevel);
  };
  return check(reqMainOrSub) && check(reqPartner);
}

function formatBaseStats(item: EquipmentItem, enhLv = 0): string {
  const mult = 1 + enhLv * 0.08;
  const parts: string[] = [];
  if (item.baseAtk > 0) parts.push(`攻+${Math.round(item.baseAtk * mult)}`);
  if (item.baseHp > 0) parts.push(`血+${Math.round(item.baseHp * mult)}`);
  if (item.baseDef > 0) parts.push(`防+${Math.round(item.baseDef * mult)}`);
  return parts.join(" · ");
}

export interface CaveAbodeHandlers {
  onStart: () => void;
  onStartCampaign: (stageId: StageId) => void;
  onStartSecretRealm: (id: SecretRealmId) => void;
  onStartTribulation: () => void;
  onSetRunMode: (mode: "campaign" | "secret_realm") => void;
  onSelectStage: (id: StageId) => void;
  onUnlockStage: (id: StageId) => void;
  onSelectSecretRealm: (id: SecretRealmId) => void;
  onSetSecretRealmTier: (tier: number) => void;
  onSetDifficulty: (diff: DifficultyId) => void;
  onEquipItem: (uid: string) => void;
  onEquipBestAll: () => void;
  onSalvageItem: (uid: string) => void;
  onSalvageBulk: (maxRarity: "common" | "spirit" | "treasure") => void;
  onSetAutoSalvage: (r: AutoSalvageRarity) => void;
  onEnhanceSlot: (slot: EquipSlot) => void;
  onReforgeSlot: (slot: EquipSlot) => void;
  onLearnArt: (id: ArtId) => void;
  onUpgradeArt: (id: ArtId) => void;
  onToggleEquipArt: (id: ArtId) => void;
  onRefineTreasure: (id: TreasureId) => void;
  onEquipTreasure: (id: TreasureId, slotIdx: 0 | 1) => void;
  onPillBreakthrough: () => void;
  onSelectMainArt: (id: ArtId) => void;
  onSelectRoot: (id: RootId) => void;
  onUpgradeRoot: (id: RootId) => void;
  onUpgradeMeridian: (id: MeridianId) => void;
  onResetMeridians: () => void;
  onRelicAction: (id: RelicId) => void;
  onExportSave: () => string;
  onImportSave: (code: string) => boolean;
  onCloseToTown?: () => void;
}

export class CaveAbodeMenu {
  readonly root: HTMLDivElement;
  private tab: CaveTab = "campaign";
  private cultSubTab: CultSubTab = "meridians";
  private worldTab: WorldTier | null = null;
  private saveDrawerOpen = false;
  private saveDrawerText = "";
  private saveDrawerStatus = "";
  private handlers: CaveAbodeHandlers;
  private latestSave: SaveData | null = null;
  private latestInTown = false;
  private lastRenderKey = "";

  constructor(handlers: CaveAbodeHandlers) {
    this.handlers = handlers;
    this.root = document.createElement("div");
    this.root.className = "overlay-backdrop menu-vista pointer-on";
  }

  /** Programmatic tab switch for verification/showcase screenshots */
  setTab(tab: CaveTab, cultSubTab?: CultSubTab): void {
    this.tab = tab;
    if (cultSubTab) this.cultSubTab = cultSubTab;
    this.lastRenderKey = "";
    if (this.latestSave) this.render(true, this.latestSave, this.latestInTown);
  }

  render(visible: boolean, save: SaveData, inTownOverlay = false): void {
    this.root.style.display = visible ? "flex" : "none";
    if (!visible) return;
    this.latestSave = save;
    this.latestInTown = inTownOverlay;

    const activeStage = getStageDef(save.selectedStage);
    const activeWorld: WorldTier = this.worldTab ?? activeStage.world;
    const key = [
      inTownOverlay ? 1 : 0,
      this.tab,
      this.cultSubTab,
      activeWorld,
      this.saveDrawerOpen ? 1 : 0,
      this.saveDrawerStatus,
      save.difficulty,
      save.runMode,
      save.playerLevel,
      save.playerXp,
      save.rpgRealmIndex,
      save.selectedStage,
      save.unlockedStages.join(","),
      save.clearedChapters.join(","),
      save.selectedSecretRealm,
      save.secretRealmTier,
      JSON.stringify(save.maxSecretWave),
      save.swordSouls,
      save.refineIron,
      save.breakthroughPills,
      save.daoPoints,
      save.treasureEssence,
      save.selectedMainArt,
      save.equippedSubArts.join(","),
      save.equippedPassives.join(","),
      JSON.stringify(save.learnedArts),
      JSON.stringify(save.equippedGear),
      save.inventory.map((i) => `${i.uid}:${i.score}`).join(","),
      JSON.stringify(save.equipEnhanceLevels),
      save.autoSalvageMaxRarity,
      JSON.stringify(save.unlockedTreasures),
      save.equippedTreasures.join(","),
      save.selectedRoot,
      JSON.stringify(save.rootLevels),
      JSON.stringify(save.meridianLevels),
      save.selectedRelic ?? "",
      save.unlockedRelics.join(","),
      save.unlockedFusions.length,
      save.records.length,
    ].join("|");
    if (key === this.lastRenderKey) return;
    this.lastRenderKey = key;

    const stats = computeRpgPlayerStats(save);
    const realmIdx = Math.max(0, Math.min(RPG_REALMS_DATA.length - 1, save.rpgRealmIndex));
    const curRealm = RPG_REALMS_DATA[realmIdx];
    const nextRealm = realmIdx < RPG_REALMS_DATA.length - 1 ? RPG_REALMS_DATA[realmIdx + 1] : null;
    const formTier = computeRpgFormTier(realmIdx, save.playerLevel);
    const formName = IMMORTAL_FORM_NAMES[formTier];
    const xpNeed = rpgXpForLevel(save.playerLevel);
    const xpPct = save.playerLevel >= 100 ? 100 : Math.min(100, (save.playerXp / Math.max(1, xpNeed)) * 100);
    const atRealmCap = nextRealm !== null && save.playerLevel >= curRealm.levelCap;
    const diffDef = DIFFICULTIES_DATA[save.difficulty];
    const activeChapter = getChapterByStage(save.selectedStage);
    const activeSecret = SECRET_REALMS_DATA[save.selectedSecretRealm];

    const diffPillsHtml = DIFFICULTY_IDS.map((did) => {
      const d = DIFFICULTIES_DATA[did];
      const active = save.difficulty === did;
      return `<button type="button" class="diff-pill${active ? " active" : ""}" data-set-diff="${did}" style="--dcol:${d.color}">${d.short}</button>`;
    }).join("");

    const launchLabel =
      save.runMode === "secret_realm"
        ? `闯荡秘境 · ${activeSecret.name} ${save.secretRealmTier}层`
        : `踏入主线 · 第${activeChapter.chapterNum}章`;

    const breakthroughBlock = atRealmCap && nextRealm
      ? `
        <div class="rpg-breakthrough-box">
          <div class="rpg-bt-title">⚡ 已至${curRealm.name}瓶颈 · 可破境至「${nextRealm.name}」</div>
          <div class="rpg-bt-btns">
            <button type="button" class="rpg-bt-btn is-trib" data-start-tribulation>渡劫台试炼</button>
            <button type="button" class="rpg-bt-btn is-pill" data-pill-breakthrough ${save.breakthroughPills >= nextRealm.pillCost ? "" : "disabled"}>
              服丹破境 (${nextRealm.pillCost}丹)
            </button>
          </div>
        </div>
      `
      : nextRealm
        ? `<div class="rpg-next-realm-hint">距下一境「${nextRealm.name}」瓶颈还差 ${Math.max(0, curRealm.levelCap - save.playerLevel)} 级</div>`
        : `<div class="rpg-next-realm-hint is-max">已登临神界至尊「鸿蒙神尊」</div>`;

    const saveDrawerHtml = this.saveDrawerOpen
      ? `
        <div class="save-drawer">
          <div class="save-drawer-head">
            <span>存档码（CSC5）导出 / 导入</span>
            <button type="button" class="mini-btn" data-toggle-save-drawer>收起</button>
          </div>
          <textarea class="save-drawer-area" data-save-textarea placeholder="点击导出生成存档码，或粘贴 CSC5: 存档码后点击导入">${escapeHtml(this.saveDrawerText)}</textarea>
          <div class="save-drawer-actions">
            <button type="button" class="mini-btn" data-export-save>生成导出码</button>
            <button type="button" class="mini-btn" data-import-save>导入存档码</button>
            ${this.saveDrawerStatus ? `<span class="save-drawer-status">${escapeHtml(this.saveDrawerStatus)}</span>` : ""}
          </div>
        </div>
      `
      : "";

    let bodyHtml = "";
    if (this.tab === "campaign") {
      bodyHtml = this.renderCampaignTab(save, activeWorld);
    } else if (this.tab === "secret_realms") {
      bodyHtml = this.renderSecretRealmsTab(save);
    } else if (this.tab === "equipment") {
      bodyHtml = this.renderEquipmentTab(save);
    } else if (this.tab === "skills") {
      bodyHtml = this.renderSkillsTab(save);
    } else if (this.tab === "treasures") {
      bodyHtml = this.renderTreasuresTab(save);
    } else {
      bodyHtml = this.renderCultivationTab(save);
    }

    this.root.innerHTML = `
      <div class="menu-layout rpg-menu-layout">
        <div class="title-column rpg-hero-col">
          <div class="rpg-title-block">
            <h1 class="game-title">云深剑鸣<span class="title-seal">封神</span></h1>
          </div>

          <div class="rpg-char-card" style="--rcol:${curRealm.color}">
            <div class="rpg-char-top">
              <div>
                <span class="rpg-realm-badge" style="background:${curRealm.color}">${curRealm.name}</span>
                <span class="rpg-lv-text">Lv.${save.playerLevel} / ${curRealm.levelCap}</span>
              </div>
              <div class="rpg-power-badge">战力 <b>${formatDamageNum(stats.combatPower)}</b></div>
            </div>
            <div class="rpg-form-line">仙姿法相：<b>${formName}</b> · <span>${ARTS_DATA[save.selectedMainArt].name}</span></div>
            <div class="rpg-xp-wrap">
              <div class="rpg-xp-track"><div class="rpg-xp-fill" style="width:${xpPct.toFixed(1)}%"></div></div>
              <div class="rpg-xp-label">${save.playerLevel >= 100 ? "修为圆满" : `灵气 ${Math.floor(save.playerXp)} / ${xpNeed}`}</div>
            </div>
            <div class="rpg-stat-grid">
              <div class="rpg-stat-cell"><span>攻击</span><b>${formatDamageNum(stats.atk)}</b></div>
              <div class="rpg-stat-cell"><span>道心</span><b>${formatDamageNum(stats.maxHp)}</b></div>
              <div class="rpg-stat-cell"><span>防御</span><b>${formatDamageNum(stats.def)}</b></div>
              <div class="rpg-stat-cell"><span>暴击</span><b>${(stats.critRate * 100).toFixed(1)}%</b></div>
            </div>
            ${breakthroughBlock}
          </div>

          <div class="rpg-diff-panel">
            <div class="rpg-diff-head">
              <span class="rpg-diff-title">全局难度</span>
              <span class="rpg-diff-mult" style="color:${diffDef.color}">${diffDef.name} · 经验×${diffDef.xpMult.toFixed(2).replace(/\.00$/, "")} 爆率×${diffDef.dropRateMult.toFixed(2).replace(/\.00$/, "")}</span>
            </div>
            <div class="diff-pills">${diffPillsHtml}</div>
            <div class="rpg-diff-desc">${diffDef.desc}</div>
          </div>

          <button type="button" class="primary-ink-btn rpg-launch-btn" data-start>${launchLabel}</button>

          <div class="rpg-util-row">
            <button type="button" class="rpg-link-btn" data-toggle-save-drawer>存档备份 (CSC5)</button>
            <span class="rpg-ver-note">v6.0 · 云深仙镇</span>
          </div>
          ${saveDrawerHtml}
        </div>

        <div class="cave-panel rpg-cave-panel">
          <div class="rpg-currency-bar">
            <span class="curr-chip is-stone">灵石 <b>${formatDamageNum(save.swordSouls)}</b></span>
            <span class="curr-chip is-iron">玄铁 <b>${formatDamageNum(save.refineIron)}</b></span>
            <span class="curr-chip is-pill">破境丹 <b>${save.breakthroughPills}</b></span>
            <span class="curr-chip is-dao">悟道点 <b>${save.daoPoints}</b></span>
            <span class="curr-chip is-ess">灵粹 <b>${save.treasureEssence}</b></span>
            ${inTownOverlay ? `<button type="button" class="cave-close-town-btn" data-close-to-town>× 返回云深仙镇 (Esc)</button>` : ""}
          </div>
          <div class="cave-tabs rpg-cave-tabs">
            <div class="tab-group rpg-tab-group">
              <button type="button" class="tab-btn${this.tab === "campaign" ? " active" : ""}" data-tab="campaign">主线征途</button>
              <button type="button" class="tab-btn${this.tab === "secret_realms" ? " active" : ""}" data-tab="secret_realms">试炼秘境</button>
              <button type="button" class="tab-btn${this.tab === "equipment" ? " active" : ""}" data-tab="equipment">装备炼器</button>
              <button type="button" class="tab-btn${this.tab === "skills" ? " active" : ""}" data-tab="skills">藏经阁</button>
              <button type="button" class="tab-btn${this.tab === "treasures" ? " active" : ""}" data-tab="treasures">本命法宝</button>
              <button type="button" class="tab-btn${this.tab === "cultivation" ? " active" : ""}" data-tab="cultivation">道躯判词</button>
            </div>
          </div>
          <div class="rpg-panel-body">
            ${bodyHtml}
          </div>
        </div>
      </div>
    `;

    this.bindEvents(save);
  }

  private renderCampaignTab(save: SaveData, activeWorld: WorldTier): string {
    const worldTabsHtml = WORLD_TIERS.map((wt) => {
      const stages = STAGES_DATA.filter((s) => s.world === wt.id);
      const cleared = stages.filter((s) => save.clearedChapters.includes(s.id)).length;
      return `<button type="button" class="world-tab-btn${activeWorld === wt.id ? " active" : ""}" data-world-tab="${wt.id}" style="--wtcol:${wt.badgeColor}">
        <span class="wt-dot" style="background:${wt.badgeColor}"></span>${wt.name} <em>${cleared}/${stages.length}</em>
      </button>`;
    }).join("");
    const activeWorldMeta = WORLD_TIERS.find((w) => w.id === activeWorld) ?? WORLD_TIERS[0];

    const cards = STAGES_DATA.filter((st) => st.world === activeWorld)
      .map((st) => {
        const ch = getChapterByStage(st.id);
        const unlocked = save.unlockedStages.includes(st.id);
        const cleared = save.clearedChapters.includes(st.id);
        const selected = save.runMode === "campaign" && save.selectedStage === st.id;
        const canUnlock = !unlocked && save.swordSouls >= st.unlockCost;
        const rewardBits: string[] = [`灵石${ch.firstClearStones}`, `丹${ch.firstClearPills}`];
        if (ch.firstClearTreasure) rewardBits.unshift(TREASURES_DATA[ch.firstClearTreasure].name);
        if (ch.firstClearArt) rewardBits.unshift(`《${ARTS_DATA[ch.firstClearArt].name}》`);

        return `
          <div class="stage-card rpg-chapter-card${selected ? " selected" : ""}${unlocked ? "" : " locked"}" data-select-stage="${st.id}" style="--scol:${st.accentColor}">
            <div class="root-head">
              <span class="root-name" style="color:${st.accentColor}">${ch.title}</span>
              <span class="rpg-rec-lv${save.playerLevel >= ch.recLevel ? " ok" : " warn"}">推荐 Lv.${ch.recLevel}</span>
            </div>
            <div class="stage-tags">
              <span class="stage-terrain-chip" style="border-color:${st.accentColor};color:${st.accentColor}">${st.terrainTag}</span>
              ${cleared ? `<span class="rpg-cleared-tag">已首通</span>` : `<span class="stage-sub">首通：${rewardBits.slice(0, 2).join("+")}</span>`}
            </div>
            <div class="root-desc">${ch.storyIntro}</div>
            <div class="stage-foot rpg-ch-foot">
              <span class="stage-boss-tag">首领：${st.bossName}</span>
              ${
                unlocked
                  ? `<button type="button" class="mini-btn rpg-go-btn" data-launch-chapter="${st.id}">${selected ? "立即出征" : "征战此章"}</button>`
                  : st.unlockCost > 0
                    ? `<button type="button" class="mini-btn" data-unlock-stage="${st.id}" ${canUnlock ? "" : "disabled"}>提前启封·${st.unlockCost}灵石</button>`
                    : `<span class="secret-lock-chip">通关前章解锁</span>`
              }
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="world-tabs">${worldTabsHtml}</div>
      <div class="world-subtitle-line">${activeWorldMeta.subtitle} · 通关章节自动解锁下一章并获首通重宝，点选预览实景</div>
      <div class="stages-grid world-3">${cards}</div>
    `;
  }

  private renderSecretRealmsTab(save: SaveData): string {
    const tierDef = getSecretTierDef(save.secretRealmTier);
    const tierButtons = SECRET_REALM_TIERS.map((t) => {
      const active = save.secretRealmTier === t.tier;
      return `<button type="button" class="tier-btn${active ? " active" : ""}" data-secret-tier="${t.tier}" title="怪物 Lv.${t.monsterLevel} · 奖励×${t.rewardMult.toFixed(2)}">${t.tier}层</button>`;
    }).join("");

    const cards = SECRET_REALM_IDS.map((sid) => {
      const s = SECRET_REALMS_DATA[sid];
      const unlocked = save.playerLevel >= s.unlockLevel;
      const selected = save.runMode === "secret_realm" && save.selectedSecretRealm === sid;
      const bestWave = save.maxSecretWave[sid] ?? 0;
      return `
        <div class="secret-card${selected ? " selected" : ""}${unlocked ? "" : " locked"}" data-select-secret="${sid}" style="--srcol:${s.color}">
          <div class="secret-head">
            <span class="secret-name" style="color:${s.color}">${s.name}</span>
            <span class="secret-tag" style="border-color:${s.color};color:${s.color}">${s.tag}</span>
          </div>
          <div class="secret-spec">${s.specialty}</div>
          <div class="secret-desc">${s.desc}</div>
          <div class="secret-foot">
            <span class="secret-meta">${unlocked ? (bestWave > 0 ? `最高第 ${bestWave} 波` : "尚未挑战") : `需 Lv.${s.unlockLevel} 解锁`}</span>
            ${
              unlocked
                ? `<button type="button" class="mini-btn rpg-go-btn" data-launch-secret="${sid}">进入刷宝</button>`
                : `<span class="secret-lock-chip">未解锁</span>`
            }
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="secret-tier-banner">
        <div class="secret-tier-top">
          <span class="secret-tier-title">秘境层级：<b>${tierDef.label}</b></span>
          <span class="secret-tier-info">妖魔 Lv.${tierDef.monsterLevel} · 奖励 ×${tierDef.rewardMult.toFixed(2).replace(/\.00$/, "")} · 品质加成 +${Math.round(tierDef.rarityBonus * 100)}%</span>
        </div>
        <div class="secret-tier-row">${tierButtons}</div>
      </div>
      <div class="secret-grid">${cards}</div>
    `;
  }

  private renderEquipmentTab(save: SaveData): string {
    const equippedHtml = EQUIP_SLOTS.map((slot) => {
      const meta = EQUIP_SLOT_META[slot];
      const item = save.equippedGear[slot];
      const enhLv = save.equipEnhanceLevels[slot] ?? 0;
      const enhCost = getEnhanceCost(slot, enhLv);
      const canEnh = enhLv < 20 && save.swordSouls >= enhCost.stones && save.refineIron >= enhCost.iron;

      if (!item) {
        return `
          <div class="equip-slot-card is-empty">
            <div class="eq-head">
              ${renderSkillIcon(`equip_${slot}` as EquipIconId, { size: 28, color: "#7f8685" })}
              <div><div class="eq-name">${meta.name}槽</div><div class="eq-sub">未穿戴</div></div>
            </div>
            <div class="eq-actions">
              <button type="button" class="mini-btn" data-enhance-slot="${slot}" ${canEnh ? "" : "disabled"}>槽位+${enhLv} (${enhCost.iron}铁)</button>
            </div>
          </div>
        `;
      }

      const rMeta = EQUIP_RARITY_META[item.rarity];
      const refCost = getReforgeCost(item);
      const canRef = save.swordSouls >= refCost.stones && save.refineIron >= refCost.iron;
      const affixesHtml = item.affixes
        .map((a) => `<span class="eq-affix${a.isSpecial ? " is-special" : ""}">${a.label}</span>`)
        .join("");

      return `
        <div class="equip-slot-card" style="--rcol:${rMeta.color};--rbg:${rMeta.bg}">
          <div class="eq-head">
            ${renderSkillIcon(`equip_${slot}` as EquipIconId, { size: 30, color: rMeta.color, golden: item.rarity === "immortal" || item.rarity === "divine" })}
            <div class="eq-title-wrap">
              <div class="eq-name" style="color:${rMeta.color}">${item.name}${enhLv > 0 ? ` <em>+${enhLv}</em>` : ""}</div>
              <div class="eq-sub">${meta.name} · ${rMeta.name} · Lv.${item.level} · 评${item.score}</div>
            </div>
          </div>
          <div class="eq-base">${formatBaseStats(item, enhLv)}</div>
          <div class="eq-affixes">${affixesHtml}</div>
          <div class="eq-actions">
            <button type="button" class="mini-btn" data-enhance-slot="${slot}" ${canEnh ? "" : "disabled"} title="灵石${enhCost.stones} 玄铁${enhCost.iron}">强化+${enhLv + 1}</button>
            <button type="button" class="mini-btn eq-reforge-btn" data-reforge-slot="${slot}" ${canRef ? "" : "disabled"} title="灵石${refCost.stones} 玄铁${refCost.iron}">洗炼</button>
          </div>
        </div>
      `;
    }).join("");

    const bagHtml =
      save.inventory.length === 0
        ? `<div class="bag-empty">行囊尚空，前往主线或秘境斩妖即可掉落万千神装光柱！</div>`
        : save.inventory
            .slice(0, 30)
            .map((item) => {
              const rMeta = EQUIP_RARITY_META[item.rarity];
              const meta = EQUIP_SLOT_META[item.slot];
              const cur = save.equippedGear[item.slot];
              const delta = item.score - (cur?.score ?? 0);
              const deltaBadge =
                delta > 0
                  ? `<span class="eq-delta up">▲+${delta}</span>`
                  : delta < 0
                    ? `<span class="eq-delta down">${delta}</span>`
                    : `<span class="eq-delta">平</span>`;
              return `
                <div class="bag-item-card" style="--rcol:${rMeta.color};--rbg:${rMeta.bg}">
                  <div class="bag-item-top">
                    <span class="bag-item-name" style="color:${rMeta.color}">${item.name}</span>
                    ${deltaBadge}
                  </div>
                  <div class="bag-item-meta">${meta.name} · ${rMeta.name} · Lv.${item.level} · ${formatBaseStats(item)}</div>
                  <div class="eq-affixes compact">${item.affixes.slice(0, 3).map((a) => `<span class="eq-affix${a.isSpecial ? " is-special" : ""}">${a.label}</span>`).join("")}</div>
                  <div class="bag-item-actions">
                    <button type="button" class="mini-btn" data-equip-item="${item.uid}">穿戴</button>
                    <button type="button" class="mini-btn bag-sal-btn" data-salvage-item="${item.uid}">分解+${rMeta.salvageIron}铁</button>
                  </div>
                </div>
              `;
            })
            .join("");

    return `
      <div class="equip-section-title">本命六装（点击强化槽位等级永久继承，洗炼重铸词条）</div>
      <div class="equip-slots-grid">${equippedHtml}</div>
      <div class="bag-toolbar">
        <span class="bag-title">储物行囊（${save.inventory.length}/48）</span>
        <div class="bag-tools">
          <button type="button" class="mini-btn rpg-go-btn" data-equip-best>一键换装</button>
          <button type="button" class="mini-btn" data-salvage-bulk="common">分凡品</button>
          <button type="button" class="mini-btn" data-salvage-bulk="spirit">分≤灵器</button>
          <button type="button" class="mini-btn" data-salvage-bulk="treasure">分≤宝器</button>
          <label class="auto-sal-wrap">自动分解
            <select data-auto-salvage>
              <option value="none"${save.autoSalvageMaxRarity === "none" ? " selected" : ""}>关闭</option>
              <option value="common"${save.autoSalvageMaxRarity === "common" ? " selected" : ""}>凡品</option>
              <option value="spirit"${save.autoSalvageMaxRarity === "spirit" ? " selected" : ""}>≤灵器</option>
              <option value="treasure"${save.autoSalvageMaxRarity === "treasure" ? " selected" : ""}>≤宝器</option>
            </select>
          </label>
        </div>
      </div>
      <div class="bag-grid">${bagHtml}</div>
    `;
  }

  private renderSkillsTab(save: SaveData): string {
    const activeFusions = FUSION_RECIPES.filter((r) =>
      isFusionActiveForSave(save, r.requiredMainOrSub, r.requiredPartner)
    );
    const fusionStrip =
      activeFusions.length > 0
        ? activeFusions
            .map(
              (f) =>
                `<span class="fusion-chip-active" style="border-color:${f.color}">${renderSkillIcon(f.id, { size: 18, color: f.color, golden: true })}合道·《${f.name}》</span>`
            )
            .join("")
        : `<span class="fusion-chip-hint">装配的配对神通均达 Lv.5 满重时，自动激活合道演化神通！</span>`;

    const renderCard = (id: ArtId) => {
      const def = ARTS_DATA[id];
      const sc = SCHOOL_META[def.school];
      const lv = save.learnedArts[id] ?? 0;
      const learned = lv > 0;
      const isEquipped =
        def.slot === "main"
          ? save.selectedMainArt === id
          : def.slot === "sub"
            ? save.equippedSubArts.includes(id)
            : save.equippedPassives.includes(id);
      const learnStoneCost = def.slot === "main" ? 60 : 80;
      const upStoneCost = lv * 65 + 40;
      const canLearn = !learned && save.daoPoints >= 1 && save.swordSouls >= learnStoneCost;
      const canUp = learned && lv < def.maxLevel && save.daoPoints >= 1 && save.swordSouls >= upStoneCost;
      const isMax = learned && lv >= def.maxLevel;

      return `
        <div class="skill-lib-card${isEquipped ? " is-equipped" : ""}${isMax ? " is-max" : ""}${learned ? "" : " is-locked"}" style="--scol:${def.color}">
          <div class="sl-head">
            ${renderSkillIcon(id, { size: 30, color: def.color, golden: isMax })}
            <div class="sl-title-wrap">
              <div class="sl-name">${def.name} <span class="sl-school">${sc.short}</span></div>
              <div class="sl-lv">${learned ? `Lv.${lv}/${def.maxLevel}` : "未参悟"}${isEquipped ? " · 已装配" : ""}</div>
            </div>
          </div>
          <div class="sl-desc">${def.summary}</div>
          <div class="sl-actions">
            ${
              !learned
                ? `<button type="button" class="mini-btn" data-learn-art="${id}" ${canLearn ? "" : "disabled"}>参悟 (1点·${learnStoneCost}石)</button>`
                : `
                  <button type="button" class="mini-btn" data-toggle-art="${id}">${def.slot === "main" ? (isEquipped ? "主修中" : "设为主修") : isEquipped ? "卸下" : "装配"}</button>
                  <button type="button" class="mini-btn${isMax ? "" : " rpg-go-btn"}" data-upgrade-art="${id}" ${canUp ? "" : "disabled"}>${isMax ? "已圆满" : `精进 (1点·${upStoneCost}石)`}</button>
                `
            }
          </div>
        </div>
      `;
    };

    return `
      <div class="skill-lib-banner">
        <div class="sl-loadout-info">当前装配：主修 <b>1/1</b> · 辅修 <b>${save.equippedSubArts.length}/4</b> · 心法 <b>${save.equippedPassives.length}/3</b></div>
        <div class="sl-fusion-strip">${fusionStrip}</div>
      </div>
      <div class="equip-section-title">本命主修（选 1）</div>
      <div class="skill-lib-grid">${MAIN_ART_IDS.map(renderCard).join("")}</div>
      <div class="equip-section-title">辅修神通（装 4）</div>
      <div class="skill-lib-grid">${SUB_ART_IDS.map(renderCard).join("")}</div>
      <div class="equip-section-title">护道心法（装 3）</div>
      <div class="skill-lib-grid">${PASSIVE_ART_IDS.map(renderCard).join("")}</div>
    `;
  }

  private renderTreasuresTab(save: SaveData): string {
    const slotStrip = ([0, 1] as const)
      .map((idx) => {
        const tid = save.equippedTreasures[idx];
        const keyLabel = idx === 0 ? "E" : "Q";
        if (!tid) {
          return `<div class="tr-equipped-slot is-empty"><span>[${keyLabel}]</span> 未佩法宝</div>`;
        }
        const t = TREASURES_DATA[tid];
        const stars = save.unlockedTreasures[tid] ?? 1;
        return `<div class="tr-equipped-slot" style="border-color:${t.color}">${renderSkillIcon(tid, { size: 28, color: t.color, golden: true })}<div><b>[${keyLabel}] ${t.name}</b><small>${"★".repeat(stars)}${"☆".repeat(5 - stars)} · CD ${t.cd}s</small></div></div>`;
      })
      .join("");

    const cards = TREASURE_IDS.map((tid) => {
      const t = TREASURES_DATA[tid];
      const stars = save.unlockedTreasures[tid] ?? 0;
      const owned = stars > 0;
      const in0 = save.equippedTreasures[0] === tid;
      const in1 = save.equippedTreasures[1] === tid;
      const refCost = getTreasureRefineCost(Math.max(1, stars));
      const canRefine = owned && stars < 5 && save.treasureEssence >= refCost.essence && save.swordSouls >= refCost.stones;

      return `
        <div class="treasure-card${owned ? "" : " is-locked"}${in0 || in1 ? " is-equipped" : ""}" style="--tcol:${t.color}">
          <div class="tr-head">
            ${renderSkillIcon(tid, { size: 34, color: t.color, golden: owned && (tid === "donghuang_bell" || tid === "hongmeng_pagoda" || stars >= 4) })}
            <div class="tr-title-wrap">
              <div class="tr-name" style="color:${owned ? t.color : "#5a6060"}">${t.name}</div>
              <div class="tr-meta">${owned ? `${"★".repeat(stars)}${"☆".repeat(5 - stars)}` : t.sourceHint} · CD ${t.cd}s</div>
            </div>
            <span class="tr-tag">${t.tag}</span>
          </div>
          <div class="tr-desc"><b>被动：</b>${t.passiveDesc}</div>
          <div class="tr-desc"><b>主动：</b>${t.activeDesc}</div>
          <div class="tr-actions">
            ${
              owned
                ? `
                  <button type="button" class="mini-btn${in0 ? " active-slot" : ""}" data-equip-treasure="${tid}:0">${in0 ? "E槽已佩" : "配 E 槽"}</button>
                  <button type="button" class="mini-btn${in1 ? " active-slot" : ""}" data-equip-treasure="${tid}:1">${in1 ? "Q槽已佩" : "配 Q 槽"}</button>
                  <button type="button" class="mini-btn${stars < 5 ? " rpg-go-btn" : ""}" data-refine-treasure="${tid}" ${canRefine ? "" : "disabled"}>${stars >= 5 ? "五星圆满" : `升星(${refCost.essence}粹·${refCost.stones}石)`}</button>
                `
                : `<span class="tr-lock-hint">获取途径：${t.sourceHint}</span>`
            }
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="tr-slot-strip">${slotStrip}</div>
      <div class="treasure-grid">${cards}</div>
    `;
  }

  private renderCultivationTab(save: SaveData): string {
    const subTabs = `
      <div class="cult-sub-tabs">
        <button type="button" class="world-tab-btn${this.cultSubTab === "meridians" ? " active" : ""}" data-cult-sub="meridians">周天道躯</button>
        <button type="button" class="world-tab-btn${this.cultSubTab === "roots" ? " active" : ""}" data-cult-sub="roots">灵根佩玉</button>
        <button type="button" class="world-tab-btn${this.cultSubTab === "records" ? " active" : ""}" data-cult-sub="records">判词录 (${save.records.length})</button>
      </div>
    `;

    if (this.cultSubTab === "meridians") {
      const cult = computeCultivationBonuses(save.meridianLevels);
      const chips = [
        `道心 +${cult.bonusMaxHp}`,
        `全伤 +${Math.round(cult.damageBonus * 100)}%`,
        `减伤 +${Math.round(cult.baseDamageReduction * 100)}%`,
        `冷却 -${(cult.cooldownCut * 100).toFixed(1).replace(/\.0$/, "")}%`,
        `重掷 ${cult.rerollsPerRun}`,
        `涅槃 ${cult.revivesPerRun}`,
      ]
        .map((txt) => `<span class="cult-stat-chip">${txt}</span>`)
        .join("");

      const meridiansHtml = MERIDIANS_DATA.map((m) => {
        const lv = save.meridianLevels?.[m.id] ?? 0;
        const isMax = lv >= m.maxLevel;
        const nextCost = isMax ? 0 : m.costs[lv];
        const canBuy = !isMax && save.swordSouls >= nextCost;
        const pips = Array.from(
          { length: m.maxLevel },
          (_, i) => `<i class="meridian-pip${i < lv ? " on" : ""}${isMax ? " gold" : ""}"></i>`
        ).join("");
        return `
          <div class="meridian-card${isMax ? " is-max" : ""}" style="--mcol:${m.color}">
            <div class="meridian-head">
              ${renderSkillIcon(m.id, { size: 30, color: m.color, golden: isMax })}
              <div class="meridian-title-wrap">
                <div class="meridian-title-row">
                  <span class="meridian-name" style="color:${isMax ? "#8c640d" : m.color}">${m.name}</span>
                  <span class="meridian-tag">${m.tag}</span>
                </div>
                <div class="meridian-lv-row"><span class="meridian-pips">${pips}</span><span class="meridian-lv">${lv}/${m.maxLevel}</span></div>
              </div>
            </div>
            <div class="meridian-desc">${m.summary}</div>
            <div class="meridian-foot">
              <span class="meridian-rate">${m.perRankLabel}</span>
              <button type="button" class="mini-btn" data-upgrade-meridian="${m.id}" ${canBuy ? "" : "disabled"}>${isMax ? "已圆满" : `${lv === 0 ? "启脉" : "淬脉"} · ${nextCost}石`}</button>
            </div>
          </div>
        `;
      }).join("");

      return `
        ${subTabs}
        <div class="cultivation-banner">
          <div class="cult-banner-top">
            <div><span class="cult-realm-badge">${cult.realmTitle}</span><span class="cult-rank-text">周天道躯 ${cult.totalRanks} / ${cult.maxTotalRanks} 重</span></div>
            <button type="button" class="mini-btn reset-cult-btn" data-reset-cultivation ${cult.totalRanks > 0 ? "" : "disabled"}>散功重修 · 无损返石</button>
          </div>
          <div class="cult-stats-row">${chips}</div>
        </div>
        <div class="meridians-grid">${meridiansHtml}</div>
      `;
    }

    if (this.cultSubTab === "roots") {
      const rootsHtml = ROOTS_DATA.map((r) => {
        const lv = save.rootLevels[r.id];
        const selected = save.selectedRoot === r.id;
        const isMax = lv >= r.maxLevel;
        const nextCost = isMax ? 0 : r.costs[lv];
        const canBuy = !isMax && save.swordSouls >= nextCost;
        return `
          <div class="root-card${selected ? " selected" : ""}" data-select-root="${r.id}">
            <div class="root-head"><span class="root-name" style="color:${r.color}">${r.name}</span><span class="root-lv">${lv === 0 ? "未启" : `${lv}/${r.maxLevel}阶`}</span></div>
            <div class="root-desc">${r.baseDesc}<br/>${r.perLevelDesc}</div>
            <button type="button" class="mini-btn" data-upgrade-root="${r.id}" ${canBuy ? "" : "disabled"}>${isMax ? "已圆满" : `${lv === 0 ? "启灵" : "淬炼"} · ${nextCost} 灵石`}</button>
          </div>
        `;
      }).join("");

      const relicsHtml = RELICS_DATA.map((rel) => {
        const unlocked = save.unlockedRelics.includes(rel.id);
        const equipped = save.selectedRelic === rel.id;
        const canBuy = unlocked || save.swordSouls >= rel.cost;
        return `
          <button type="button" class="relic-chip${equipped ? " selected" : ""}${unlocked ? "" : " locked"}" data-relic="${rel.id}" style="--wcol:${rel.color}" ${canBuy ? "" : "disabled"}>
            <span class="relic-head"><b>${rel.name}</b><span class="relic-cost">${equipped ? "已佩" : unlocked ? "可佩" : `${rel.cost}灵石`}</span></span>
            <span class="relic-desc">${rel.summary}</span>
          </button>
        `;
      }).join("");

      return `
        ${subTabs}
        <div class="equip-section-title">灵根淬炼</div>
        <div class="roots-grid">${rootsHtml}</div>
        <div class="equip-section-title" style="margin-top:8px">古宝佩玉（可佩 1 枚）</div>
        <div class="relics-grid">${relicsHtml}</div>
      `;
    }

    const recordsHtml =
      save.records.length === 0
        ? `<div class="codex-item"><div class="codex-desc">尚无历练留痕。出山一战，判词自归卷中。</div></div>`
        : save.records
            .slice(0, 12)
            .map((rec) => {
              const tag = rec.ascendedRealmName
                ? `破境→${rec.ascendedRealmName}`
                : rec.runKind === "secret_realm"
                  ? `秘境·第${rec.secretWave ?? 1}波`
                  : rec.outcome === "victory"
                    ? "主线告捷"
                    : "历练归山";
              const mvpHtml =
                rec.skillStats && rec.skillStats.length > 0
                  ? `<div class="record-mvp-row">${rec.skillStats
                      .slice(0, 3)
                      .map(
                        (st) =>
                          `<span class="record-mvp-chip">${renderSkillIcon(st.id, { size: 16, color: st.color, golden: st.kind === "fusion" })}<span>${st.name}</span><em>${st.sharePct.toFixed(0)}%</em></span>`
                      )
                      .join("")}${rec.metrics ? `<span class="record-total-dmg">总伤 ${formatDamageNum(rec.metrics.totalDamage)}</span>` : ""}</div>`
                  : "";
              return `
                <div class="record-item">
                  <div class="codex-title" style="color:${rec.outcome === "victory" ? "#2b7a78" : "#6c4844"}">
                    ${tag} · ${rec.stageName} · 斩妖 ${rec.kills}（+${rec.soulsEarned} 灵石）
                  </div>
                  <div class="codex-desc">${rec.poem.join("")}</div>
                  ${mvpHtml}
                </div>
              `;
            })
            .join("");

    return `${subTabs}<div class="records-list">${recordsHtml}</div>`;
  }

  private bindEvents(save: SaveData): void {
    this.root.querySelector("[data-start]")?.addEventListener("click", () => this.handlers.onStart());
    this.root.querySelector("[data-start-tribulation]")?.addEventListener("click", () => this.handlers.onStartTribulation());
    this.root.querySelector("[data-pill-breakthrough]")?.addEventListener("click", () => this.handlers.onPillBreakthrough());

    this.root.querySelectorAll("[data-set-diff]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onSetDifficulty((el as HTMLElement).dataset.setDiff as DifficultyId);
      });
    });

    this.root.querySelectorAll("[data-tab]").forEach((el) => {
      el.addEventListener("click", () => {
        this.tab = (el as HTMLElement).dataset.tab as CaveTab;
        this.lastRenderKey = "";
        if (this.latestSave) this.render(true, this.latestSave);
      });
    });
    this.root.querySelectorAll("[data-cult-sub]").forEach((el) => {
      el.addEventListener("click", () => {
        this.cultSubTab = (el as HTMLElement).dataset.cultSub as CultSubTab;
        this.lastRenderKey = "";
        if (this.latestSave) this.render(true, this.latestSave);
      });
    });
    this.root.querySelectorAll("[data-world-tab]").forEach((el) => {
      el.addEventListener("click", () => {
        this.worldTab = (el as HTMLElement).dataset.worldTab as WorldTier;
        const firstInWorld = STAGES_DATA.find((s) => s.world === this.worldTab);
        if (firstInWorld && save.unlockedStages.includes(firstInWorld.id)) {
          this.handlers.onSelectStage(firstInWorld.id);
        }
        this.lastRenderKey = "";
        if (this.latestSave) this.render(true, this.latestSave);
      });
    });

    this.root.querySelectorAll("[data-select-stage]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        const stId = (el as HTMLElement).dataset.selectStage as StageId;
        if (save.unlockedStages.includes(stId)) {
          this.handlers.onSetRunMode("campaign");
          this.handlers.onSelectStage(stId);
        }
      });
    });
    this.root.querySelectorAll("[data-launch-chapter]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.handlers.onStartCampaign((el as HTMLElement).dataset.launchChapter as StageId);
      });
    });
    this.root.querySelectorAll("[data-unlock-stage]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.handlers.onUnlockStage((el as HTMLElement).dataset.unlockStage as StageId);
      });
    });

    this.root.querySelectorAll("[data-secret-tier]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onSetSecretRealmTier(Number((el as HTMLElement).dataset.secretTier || 1));
      });
    });
    this.root.querySelectorAll("[data-select-secret]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        const sid = (el as HTMLElement).dataset.selectSecret as SecretRealmId;
        if (save.playerLevel >= SECRET_REALMS_DATA[sid].unlockLevel) {
          this.handlers.onSelectSecretRealm(sid);
        }
      });
    });
    this.root.querySelectorAll("[data-launch-secret]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.handlers.onStartSecretRealm((el as HTMLElement).dataset.launchSecret as SecretRealmId);
      });
    });

    this.root.querySelector("[data-equip-best]")?.addEventListener("click", () => this.handlers.onEquipBestAll());
    this.root.querySelectorAll("[data-salvage-bulk]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onSalvageBulk((el as HTMLElement).dataset.salvageBulk as "common" | "spirit" | "treasure");
      });
    });
    this.root.querySelector("[data-auto-salvage]")?.addEventListener("change", (e) => {
      this.handlers.onSetAutoSalvage((e.target as HTMLSelectElement).value as AutoSalvageRarity);
    });
    this.root.querySelectorAll("[data-equip-item]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onEquipItem((el as HTMLElement).dataset.equipItem!);
      });
    });
    this.root.querySelectorAll("[data-salvage-item]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onSalvageItem((el as HTMLElement).dataset.salvageItem!);
      });
    });
    this.root.querySelectorAll("[data-enhance-slot]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onEnhanceSlot((el as HTMLElement).dataset.enhanceSlot as EquipSlot);
      });
    });
    this.root.querySelectorAll("[data-reforge-slot]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onReforgeSlot((el as HTMLElement).dataset.reforgeSlot as EquipSlot);
      });
    });

    this.root.querySelectorAll("[data-learn-art]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onLearnArt((el as HTMLElement).dataset.learnArt as ArtId);
      });
    });
    this.root.querySelectorAll("[data-upgrade-art]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onUpgradeArt((el as HTMLElement).dataset.upgradeArt as ArtId);
      });
    });
    this.root.querySelectorAll("[data-toggle-art]").forEach((el) => {
      el.addEventListener("click", () => {
        const artId = (el as HTMLElement).dataset.toggleArt as ArtId;
        if (ARTS_DATA[artId].slot === "main") this.handlers.onSelectMainArt(artId);
        else this.handlers.onToggleEquipArt(artId);
      });
    });

    this.root.querySelectorAll("[data-equip-treasure]").forEach((el) => {
      el.addEventListener("click", () => {
        const [tid, slotStr] = ((el as HTMLElement).dataset.equipTreasure ?? "").split(":");
        this.handlers.onEquipTreasure(tid as TreasureId, Number(slotStr) === 1 ? 1 : 0);
      });
    });
    this.root.querySelectorAll("[data-refine-treasure]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onRefineTreasure((el as HTMLElement).dataset.refineTreasure as TreasureId);
      });
    });

    this.root.querySelectorAll("[data-select-root]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-upgrade-root]")) return;
        this.handlers.onSelectRoot((el as HTMLElement).dataset.selectRoot as RootId);
      });
    });
    this.root.querySelectorAll("[data-upgrade-root]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.handlers.onUpgradeRoot((el as HTMLElement).dataset.upgradeRoot as RootId);
      });
    });
    this.root.querySelectorAll("[data-upgrade-meridian]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.handlers.onUpgradeMeridian((el as HTMLElement).dataset.upgradeMeridian as MeridianId);
      });
    });
    this.root.querySelector("[data-reset-cultivation]")?.addEventListener("click", () => {
      this.handlers.onResetMeridians();
    });
    this.root.querySelectorAll("[data-relic]").forEach((el) => {
      el.addEventListener("click", () => {
        this.handlers.onRelicAction((el as HTMLElement).dataset.relic as RelicId);
      });
    });

    this.root.querySelector("[data-close-to-town]")?.addEventListener("click", () => {
      this.handlers.onCloseToTown?.();
    });
    this.root.querySelectorAll("[data-toggle-save-drawer]").forEach((el) => {
      el.addEventListener("click", () => {
        this.saveDrawerOpen = !this.saveDrawerOpen;
        this.saveDrawerStatus = "";
        this.lastRenderKey = "";
        if (this.latestSave) this.render(true, this.latestSave, this.latestInTown);
      });
    });
    this.root.querySelector("[data-export-save]")?.addEventListener("click", () => {
      this.saveDrawerText = this.handlers.onExportSave();
      navigator.clipboard?.writeText(this.saveDrawerText).catch(() => {});
      this.saveDrawerStatus = "已生成存档码（已尝试复制）";
      this.lastRenderKey = "";
      if (this.latestSave) this.render(true, this.latestSave, this.latestInTown);
    });
    this.root.querySelector("[data-import-save]")?.addEventListener("click", () => {
      const area = this.root.querySelector("[data-save-textarea]") as HTMLTextAreaElement | null;
      const val = area?.value ?? "";
      this.saveDrawerText = val;
      const ok = this.handlers.onImportSave(val);
      this.saveDrawerStatus = ok ? "存档导入成功！" : "无效存档码（需 CSC5: 开头）";
      this.lastRenderKey = "";
      if (this.latestSave) this.render(true, this.latestSave, this.latestInTown);
    });
  }
}
