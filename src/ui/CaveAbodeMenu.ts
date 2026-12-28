import {
  ARTS_DATA,
  computeCultivationBonuses,
  computeImmortalForm,
  FUSION_RECIPES,
  MAIN_ART_IDS,
  MERIDIANS_DATA,
  MONSTER_CODEX,
  PASSIVE_ART_IDS,
  RELICS_DATA,
  ROOTS_DATA,
  SCHOOL_META,
  SUB_ART_IDS,
} from "../data/artsData";
import { STAGES_DATA, WORLD_TIERS, getStageDef } from "../data/stagesData";
import type {
  ArtId,
  MeridianId,
  PaceMode,
  RelicId,
  RootId,
  SaveData,
  StageId,
  WorldTier,
} from "../types";
import { formatDamageNum, renderSkillIcon } from "./skillIcons";

type CaveTab = "stages" | "roots" | "cultivation" | "codex" | "records";

export class CaveAbodeMenu {
  readonly root: HTMLDivElement;
  private tab: CaveTab = "stages";
  private worldTab: WorldTier | null = null;
  private onStart: () => void;
  private onSelectStage: (id: StageId) => void;
  private onUnlockStage: (id: StageId) => void;
  private onSelectMainArt: (id: ArtId) => void;
  private onSelectRoot: (id: RootId) => void;
  private onUpgradeRoot: (id: RootId) => void;
  private onUpgradeMeridian: (id: MeridianId) => void;
  private onResetMeridians: () => void;
  private onRelicAction: (id: RelicId) => void;
  private onSetCalamity: (level: number) => void;
  private onSetPace: (mode: PaceMode) => void;
  private latestSave: SaveData | null = null;
  private lastRenderKey = "";

  constructor(handlers: {
    onStart: () => void;
    onSelectStage: (id: StageId) => void;
    onUnlockStage: (id: StageId) => void;
    onSelectMainArt: (id: ArtId) => void;
    onSelectRoot: (id: RootId) => void;
    onUpgradeRoot: (id: RootId) => void;
    onUpgradeMeridian: (id: MeridianId) => void;
    onResetMeridians: () => void;
    onRelicAction: (id: RelicId) => void;
    onSetCalamity: (level: number) => void;
    onSetPace: (mode: PaceMode) => void;
  }) {
    this.onStart = handlers.onStart;
    this.onSelectStage = handlers.onSelectStage;
    this.onUnlockStage = handlers.onUnlockStage;
    this.onSelectMainArt = handlers.onSelectMainArt;
    this.onSelectRoot = handlers.onSelectRoot;
    this.onUpgradeRoot = handlers.onUpgradeRoot;
    this.onUpgradeMeridian = handlers.onUpgradeMeridian;
    this.onResetMeridians = handlers.onResetMeridians;
    this.onRelicAction = handlers.onRelicAction;
    this.onSetCalamity = handlers.onSetCalamity;
    this.onSetPace = handlers.onSetPace;

    this.root = document.createElement("div");
    this.root.className = "overlay-backdrop menu-vista pointer-on";
  }

  render(visible: boolean, save: SaveData): void {
    this.root.style.display = visible ? "flex" : "none";
    if (!visible) return;
    this.latestSave = save;

    const activeStage = getStageDef(save.selectedStage);
    const activeWorld: WorldTier = this.worldTab ?? activeStage.world;
    const key = [
      this.tab,
      activeWorld,
      save.swordSouls,
      save.selectedStage,
      save.unlockedStages.join(","),
      save.selectedMainArt,
      save.selectedRoot,
      save.selectedRelic ?? "",
      save.unlockedRelics.join(","),
      save.calamityLevel,
      save.maxCalamity,
      save.paceMode,
      JSON.stringify(save.rootLevels),
      JSON.stringify(save.meridianLevels),
      save.unlockedFusions.length,
      save.records.length,
    ].join(":");
    if (key === this.lastRenderKey) return;
    this.lastRenderKey = key;

    const activeWeapon = ARTS_DATA[save.selectedMainArt];
    const activeRoot = ROOTS_DATA.find((r) => r.id === save.selectedRoot) ?? ROOTS_DATA[0];
    const activeRelic = save.selectedRelic ? RELICS_DATA.find((r) => r.id === save.selectedRelic) : null;
    const cult = computeCultivationBonuses(save.meridianLevels);
    const initForm = computeImmortalForm({
      level: 1,
      realmId: "qi",
      fusionCount: 0,
      cultivationRanks: cult.totalRanks,
      isMenu: true,
    });
    const masteryDmgPct = (save.unlockedFusions.length * 2.5).toFixed(1).replace(/\.0$/, "");
    const masteryXpPct = save.unlockedFusions.length * 3;
    const soulMultTotal = (1 + save.calamityLevel * 0.18).toFixed(2).replace(/\.00$/, ".0");

    const worldTabsHtml = WORLD_TIERS.map((wt) => {
      const count = STAGES_DATA.filter((s) => s.world === wt.id).length;
      return `<button class="world-tab-btn${activeWorld === wt.id ? " active" : ""}" data-world-tab="${wt.id}" style="--wtcol:${wt.badgeColor}">
        <span class="wt-dot" style="background:${wt.badgeColor}"></span>${wt.name} <em>${count}</em>
      </button>`;
    }).join("");
    const activeWorldMeta = WORLD_TIERS.find((w) => w.id === activeWorld) ?? WORLD_TIERS[0];

    const stagesHtml = STAGES_DATA.filter((st) => st.world === activeWorld).map((st) => {
      const unlocked = save.unlockedStages.includes(st.id);
      const selected = save.selectedStage === st.id;
      const canBuy = !unlocked && save.swordSouls >= st.unlockCost;
      return `
        <div class="stage-card${selected ? " selected" : ""}${unlocked ? "" : " locked"}" data-select-stage="${st.id}" style="--scol:${st.accentColor}">
          <div class="root-head">
            <span class="root-name" style="color:${st.accentColor}">${st.name}</span>
            <span class="stage-mult">剑魄 ×${st.soulMult.toFixed(2).replace(/\.00$/, ".0")}</span>
          </div>
          <div class="stage-tags">
            <span class="stage-terrain-chip" style="border-color:${st.accentColor};color:${st.accentColor}">${st.terrainTag}</span>
            <span class="stage-sub">${st.subtitle}</span>
          </div>
          <div class="root-desc"><b>${st.mechanicName}</b>：${st.mechanicDesc}</div>
          <div class="stage-foot">
            <span class="stage-boss-tag">镇守：${st.bossName}</span>
            ${
              unlocked
                ? `<span class="stage-tag">${selected ? "已择此境" : "点选预览"}</span>`
                : `<button class="mini-btn" data-unlock-stage="${st.id}" ${canBuy ? "" : "disabled"}>启封 · ${st.unlockCost} 魄</button>`
            }
          </div>
        </div>
      `;
    }).join("");

    const weaponsHtml = MAIN_ART_IDS.map((wid) => {
      const w = ARTS_DATA[wid];
      const sc = SCHOOL_META[w.school];
      const badgeGlyph = wid === "fire_furnace" ? "炉" : sc.short;
      const selected = save.selectedMainArt === wid;
      return `
        <button class="weapon-chip${selected ? " selected" : ""}" data-select-weapon="${wid}" style="--wcol:${w.color}">
          ${renderSkillIcon(wid, { size: 24, color: w.color })}
          <span>${w.name}</span>
          <span class="weapon-chip-school">${badgeGlyph}</span>
        </button>
      `;
    }).join("");

    const relicsHtml = RELICS_DATA.map((rel) => {
      const unlocked = save.unlockedRelics.includes(rel.id);
      const equipped = save.selectedRelic === rel.id;
      const canBuy = unlocked || save.swordSouls >= rel.cost;
      return `
        <button class="relic-chip${equipped ? " selected" : ""}${unlocked ? "" : " locked"}" data-relic="${rel.id}" style="--wcol:${rel.color}" ${canBuy ? "" : "disabled"} title="${rel.summary}">
          <span class="relic-head"><b>${rel.name}</b><span class="relic-cost">${equipped ? "已佩" : unlocked ? "可佩" : `${rel.cost}魄`}</span></span>
          <span class="relic-desc">${rel.summary}</span>
        </button>
      `;
    }).join("");

    const rootsHtml = ROOTS_DATA.map((r) => {
      const lv = save.rootLevels[r.id];
      const selected = save.selectedRoot === r.id;
      const isMax = lv >= r.maxLevel;
      const nextCost = isMax ? 0 : r.costs[lv];
      const canBuy = !isMax && save.swordSouls >= nextCost;
      return `
        <div class="root-card${selected ? " selected" : ""}" data-select-root="${r.id}">
          <div class="root-head">
            <span class="root-name" style="color:${r.color}">${r.name}</span>
            <span class="root-lv">${lv === 0 ? "未启" : `${lv} / ${r.maxLevel} 阶`}</span>
          </div>
          <div class="root-desc">${r.baseDesc}<br/>${r.perLevelDesc}</div>
          <button class="mini-btn" data-upgrade-root="${r.id}" ${canBuy ? "" : "disabled"}>
            ${isMax ? "已圆满" : `${lv === 0 ? "启灵" : "淬炼"} · ${nextCost} 剑魄`}
          </button>
        </div>
      `;
    }).join("");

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
            ${renderSkillIcon(m.id, { size: 32, color: m.color, golden: isMax })}
            <div class="meridian-title-wrap">
              <div class="meridian-title-row">
                <span class="meridian-name" style="color:${isMax ? "#8c640d" : m.color}">${m.name}</span>
                <span class="meridian-tag">${m.tag}</span>
              </div>
              <div class="meridian-lv-row">
                <span class="meridian-pips">${pips}</span>
                <span class="meridian-lv">${lv}/${m.maxLevel} 重</span>
              </div>
            </div>
          </div>
          <div class="meridian-desc">${m.summary}</div>
          <div class="meridian-foot">
            <span class="meridian-rate">${m.perRankLabel}</span>
            <button class="mini-btn" data-upgrade-meridian="${m.id}" ${canBuy ? "" : "disabled"}>
              ${isMax ? "已圆满" : `${lv === 0 ? "启脉" : "淬脉"} · ${nextCost} 魄`}
            </button>
          </div>
        </div>
      `;
    }).join("");

    const cultBonusChips = [
      `道心 +${cult.bonusMaxHp}`,
      `全伤 +${Math.round(cult.damageBonus * 100)}%`,
      `减伤 +${Math.round(cult.baseDamageReduction * 100)}%`,
      `冷却 -${(cult.cooldownCut * 100).toFixed(1).replace(/\.0$/, "")}%`,
      `重掷 ${cult.rerollsPerRun}`,
      `涅槃 ${cult.revivesPerRun}`,
    ]
      .map((txt) => `<span class="cult-stat-chip">${txt}</span>`)
      .join("");

    const fusionsHtml = FUSION_RECIPES.map((f) => {
      const unlocked = save.unlockedFusions.includes(f.id);
      const sc = SCHOOL_META[f.school];
      return `
        <div class="codex-item codex-item-icon">
          ${renderSkillIcon(f.id, { size: 30, color: f.color, golden: unlocked })}
          <div class="codex-item-body">
            <div class="codex-title" style="color:${unlocked ? f.color : "#4d5254"}">
              ${unlocked ? "已悟 · " : "待证 · "}《${f.name}》（${sc.name}）
            </div>
            <div class="codex-desc">${f.description}</div>
          </div>
        </div>
      `;
    }).join("");

    const miniArtsHtml = [...MAIN_ART_IDS, ...SUB_ART_IDS, ...PASSIVE_ART_IDS]
      .map((id) => {
        const a = ARTS_DATA[id];
        const slot = a.slot === "main" ? "主" : a.slot === "sub" ? "辅" : "心";
        return `<div class="codex-chip codex-chip-icon" title="${a.summary}">${renderSkillIcon(id, { size: 22, color: a.color })}<span>${a.name}</span><span class="codex-slot">${slot}</span></div>`;
      })
      .join("");

    const monsterChipsHtml = MONSTER_CODEX.map(
      (mon) =>
        `<div class="codex-chip" title="${mon.desc}"><span class="art-dot" style="background:${mon.color}"></span><span>${mon.name}</span><span class="codex-slot">${mon.tag}</span></div>`
    ).join("");

    const recordsHtml =
      save.records.length === 0
        ? `<div class="codex-item"><div class="codex-desc">尚无渡劫留痕。入山一战，判词自归卷中。</div></div>`
        : save.records
            .slice(0, 8)
            .map((rec) => {
              const mvpHtml =
                rec.skillStats && rec.skillStats.length > 0
                  ? `<div class="record-mvp-row">${rec.skillStats
                      .slice(0, 3)
                      .map(
                        (st) =>
                          `<span class="record-mvp-chip" title="${st.name} ${formatDamageNum(st.damage)}伤 (${st.sharePct.toFixed(1)}%)">${renderSkillIcon(st.id, { size: 16, color: st.color, golden: st.kind === "fusion" })}<span>${st.name}</span><em>${st.sharePct.toFixed(0)}%</em></span>`
                      )
                      .join("")}${rec.metrics ? `<span class="record-total-dmg">总伤 ${formatDamageNum(rec.metrics.totalDamage)}</span>` : ""}</div>`
                  : "";
              return `
          <div class="record-item">
            <div class="codex-title" style="color:${rec.outcome === "victory" ? "#2b7a78" : "#6c4844"}">
              ${rec.outcome === "victory" ? "飞升" : "归山"} · ${rec.stageName ?? "终南古观"}${rec.calamityLevel ? ` · 第${rec.calamityLevel}劫` : ""} · ${rec.realmName} · 斩妖 ${rec.kills}（+${rec.soulsEarned} 剑魄）
            </div>
            <div class="codex-desc">${rec.poem.join("")}</div>
            ${mvpHtml}
          </div>
        `;
            })
            .join("");

    const bodyHtml =
      this.tab === "stages"
        ? `<div class="world-tabs">${worldTabsHtml}</div><div class="world-subtitle-line">${activeWorldMeta.subtitle} · 点选任意秘境实时切换背景实景</div><div class="stages-grid world-3">${stagesHtml}</div>`
        : this.tab === "roots"
          ? `<div class="weapon-row-label">本命主修（开局四选一）</div><div class="weapon-row">${weaponsHtml}</div><div class="weapon-desc-line">${activeWeapon.summary}</div><div class="weapon-row-label">古宝佩玉（可佩 1 枚，点选炼制/佩戴）</div><div class="relics-grid">${relicsHtml}</div><div class="weapon-row-label" style="margin-top:8px">灵根淬炼</div><div class="roots-grid">${rootsHtml}</div>`
          : this.tab === "cultivation"
            ? `<div class="cultivation-banner"><div class="cult-banner-top"><div><span class="cult-realm-badge">${cult.realmTitle}</span><span class="cult-rank-text">周天道躯 ${cult.totalRanks} / ${cult.maxTotalRanks} 重 · 道躯法相「${initForm.name}」</span></div><button class="mini-btn reset-cult-btn" data-reset-cultivation ${cult.totalRanks > 0 ? "" : "disabled"}>散功重修 · 无损返魄</button></div><div class="cult-stats-row">${cultBonusChips}</div></div><div class="meridians-grid">${meridiansHtml}</div>`
            : this.tab === "codex"
              ? `<div class="mastery-banner">剑谱悟道：已证 ${save.unlockedFusions.length}/${FUSION_RECIPES.length} 门合道 · 永久全伤 <b>+${masteryDmgPct}%</b> · 灵气经验 <b>+${masteryXpPct}%</b></div><div class="codex-list">${fusionsHtml}</div><div class="weapon-row-label" style="margin-top:12px">全部神通（4 主修 + 12 辅修 + 6 心法）</div><div class="codex-chips">${miniArtsHtml}</div><div class="weapon-row-label" style="margin-top:12px">百妖图录（${MONSTER_CODEX.length} 种妖魔 + 14 尊渡劫妖王）</div><div class="codex-chips">${monsterChipsHtml}</div>`
              : `<div class="records-list">${recordsHtml}</div>`;

    this.root.innerHTML = `
      <div class="menu-layout">
        <div class="title-column">
          <div>
            <h1 class="game-title">云深剑鸣<span class="title-seal">悟道</span></h1>
            <p class="game-tagline" style="margin-top:12px">
              停步止水，观太极聚灵蓄剑意；<br/>
              动身化虹，于墨潮留白间一剑破万法。
            </p>
          </div>
          <div class="loadout-summary">
            <span>${activeStage.name}</span>
            <span class="sep">·</span>
            <span>${activeWeapon.name}</span>
            <span class="sep">·</span>
            <span>${activeRoot.name}</span>
            <span class="sep">·</span>
            <span style="color:#8c640d">${cult.realmTitle}${cult.totalRanks > 0 ? `(${cult.totalRanks})` : ""}</span>
            ${activeRelic ? `<span class="sep">·</span><span style="color:${activeRelic.color}">${activeRelic.name}</span>` : ""}
          </div>
          <div class="calamity-row">
            <span class="calamity-label">天劫契约</span>
            <div class="calamity-ctrl">
              <button class="calamity-btn" data-calamity-step="-1" ${save.calamityLevel <= 0 ? "disabled" : ""}>−</button>
              <span class="calamity-val">${save.calamityLevel === 0 ? "凡境（0劫）" : `第 ${save.calamityLevel} 劫`}</span>
              <button class="calamity-btn" data-calamity-step="1" ${save.calamityLevel >= save.maxCalamity ? "disabled" : ""}>+</button>
            </div>
            <span class="calamity-mult">魄 ×${soulMultTotal}</span>
          </div>
          <div class="pace-switch">
            <button class="pace-btn${save.paceMode === "standard" ? " active" : ""}" data-pace="standard">标准十五刻（15分）</button>
            <button class="pace-btn${save.paceMode === "condensed" ? " active" : ""}" data-pace="condensed">凝缩悟道（7.5分）</button>
          </div>
          <button class="primary-ink-btn" data-start>入山修行</button>
        </div>

        <div class="cave-panel">
          <div class="cave-tabs">
            <div class="tab-group">
              <button class="tab-btn${this.tab === "stages" ? " active" : ""}" data-tab="stages">秘境择地</button>
              <button class="tab-btn${this.tab === "roots" ? " active" : ""}" data-tab="roots">本命·灵根</button>
              <button class="tab-btn${this.tab === "cultivation" ? " active" : ""}" data-tab="cultivation">道躯修行</button>
              <button class="tab-btn${this.tab === "codex" ? " active" : ""}" data-tab="codex">藏剑图鉴</button>
              <button class="tab-btn${this.tab === "records" ? " active" : ""}" data-tab="records">判词录</button>
            </div>
            <div class="soul-count">剑魄 ${save.swordSouls}</div>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    this.root.querySelector("[data-start]")?.addEventListener("click", () => this.onStart());
    this.root.querySelectorAll("[data-pace]").forEach((el) => {
      el.addEventListener("click", () => {
        this.onSetPace((el as HTMLElement).dataset.pace as PaceMode);
      });
    });
    this.root.querySelectorAll("[data-calamity-step]").forEach((el) => {
      el.addEventListener("click", () => {
        const delta = Number((el as HTMLElement).dataset.calamityStep || 0);
        this.onSetCalamity(save.calamityLevel + delta);
      });
    });
    this.root.querySelectorAll("[data-tab]").forEach((el) => {
      el.addEventListener("click", () => {
        this.tab = (el as HTMLElement).dataset.tab as CaveTab;
        if (this.latestSave) {
          this.lastRenderKey = "";
          this.render(true, this.latestSave);
        }
      });
    });
    this.root.querySelectorAll("[data-world-tab]").forEach((el) => {
      el.addEventListener("click", () => {
        this.worldTab = (el as HTMLElement).dataset.worldTab as WorldTier;
        const firstInWorld = STAGES_DATA.find((s) => s.world === this.worldTab);
        if (firstInWorld && this.latestSave?.unlockedStages.includes(firstInWorld.id)) {
          this.onSelectStage(firstInWorld.id);
        }
        if (this.latestSave) {
          this.lastRenderKey = "";
          this.render(true, this.latestSave);
        }
      });
    });
    this.root.querySelectorAll("[data-select-stage]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-unlock-stage]")) return;
        this.onSelectStage((el as HTMLElement).dataset.selectStage as StageId);
      });
    });
    this.root.querySelectorAll("[data-unlock-stage]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onUnlockStage((el as HTMLElement).dataset.unlockStage as StageId);
      });
    });
    this.root.querySelectorAll("[data-select-weapon]").forEach((el) => {
      el.addEventListener("click", () => {
        this.onSelectMainArt((el as HTMLElement).dataset.selectWeapon as ArtId);
      });
    });
    this.root.querySelectorAll("[data-relic]").forEach((el) => {
      el.addEventListener("click", () => {
        this.onRelicAction((el as HTMLElement).dataset.relic as RelicId);
      });
    });
    this.root.querySelectorAll("[data-select-root]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-upgrade-root]")) return;
        this.onSelectRoot((el as HTMLElement).dataset.selectRoot as RootId);
      });
    });
    this.root.querySelectorAll("[data-upgrade-root]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onUpgradeRoot((el as HTMLElement).dataset.upgradeRoot as RootId);
      });
    });
    this.root.querySelectorAll("[data-upgrade-meridian]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onUpgradeMeridian((el as HTMLElement).dataset.upgradeMeridian as MeridianId);
      });
    });
    this.root.querySelector("[data-reset-cultivation]")?.addEventListener("click", () => {
      this.onResetMeridians();
    });
  }
}
