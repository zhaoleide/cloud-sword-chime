import { ARTS_DATA } from "../data/artsData";
import { getArenaRadiusAtAngle } from "../data/stagesData";
import type { CavePanelTab, HudSnapshot, MapOverlayData, NpcId } from "../types";
import { renderSkillIcon } from "./skillIcons";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export interface HudOverlayHandlers {
  onCastTreasure?: (idx: 0 | 1) => void;
  onSummonBoss?: () => void;
  onExtract?: () => void;
  onOpenTownTab?: (tab: CavePanelTab) => void;
  onCycleCameraPitch?: () => void;
  onInteract?: () => void;
  onClaimQuest?: () => void;
  onOpenQuestTarget?: () => void;
  onToggleFullMap?: () => void;
  onTownMapNpcClick?: (id: NpcId) => void;
  onTownMapPortalClick?: () => void;
}

const TOWN_QUICK_TABS: Array<{ id: CavePanelTab; label: string }> = [
  { id: "campaign", label: "主线征途" },
  { id: "secret_realms", label: "试炼秘境" },
  { id: "equipment", label: "装备炼器" },
  { id: "skills", label: "藏经阁" },
  { id: "treasures", label: "本命法宝" },
  { id: "cultivation", label: "道躯判词" },
];

export class HudOverlay {
  readonly root: HTMLDivElement;
  private onToggleMute: () => void;
  private onTogglePause: () => void;
  private handlers: HudOverlayHandlers;

  private readonly xpHairline: HTMLDivElement;
  private readonly xpFill: HTMLDivElement;
  private readonly hpFill: HTMLDivElement;
  private readonly hpText: HTMLDivElement;
  private readonly realmEl: HTMLDivElement;
  private readonly subMetaEl: HTMLDivElement;
  private readonly townQuickBar: HTMLDivElement;
  private readonly townDiffBadge: HTMLSpanElement;
  private readonly questCard: HTMLDivElement;
  private readonly interactBtn: HTMLButtonElement;
  private readonly pitchBtn: HTMLButtonElement;
  private readonly mapBtn: HTMLButtonElement;
  private readonly timerEl: HTMLDivElement;
  private readonly killEl: HTMLDivElement;
  private readonly summonBtn: HTMLButtonElement;
  private readonly extractBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly bossHud: HTMLDivElement;
  private readonly bossName: HTMLDivElement;
  private readonly bossFill: HTMLDivElement;
  private readonly noticeEl: HTMLDivElement;
  private readonly skillDock: HTMLDivElement;
  private readonly artsRow: HTMLDivElement;
  private readonly fusionsRow: HTMLDivElement;
  private readonly treasuresRow: HTMLDivElement;
  private readonly stateHint: HTMLDivElement;
  private readonly compassWrap: HTMLDivElement;
  private readonly compassCanvas: HTMLCanvasElement;
  private readonly compassCtx: CanvasRenderingContext2D;
  private readonly compassTag: HTMLDivElement;
  private readonly fullMapOverlay: HTMLDivElement;
  private readonly fullMapTitle: HTMLDivElement;
  private readonly fullMapCanvas: HTMLCanvasElement;
  private readonly fullMapCtx: CanvasRenderingContext2D;
  private readonly fullMapLegend: HTMLDivElement;

  private lastDockSig = "";
  private lastTreasureSig = "";
  private lastQuestSig = "";
  private lastInteractSig = "";
  private currentMode: HudSnapshot["mode"] = "town";
  private lastMapData: MapOverlayData | undefined;
  private lastCompass: HudSnapshot["compass"] | undefined;

  constructor(
    onToggleMute: () => void,
    onTogglePause: () => void,
    handlers: HudOverlayHandlers = {}
  ) {
    this.onToggleMute = onToggleMute;
    this.onTogglePause = onTogglePause;
    this.handlers = handlers;

    this.root = document.createElement("div");
    this.root.style.display = "none";

    this.root.innerHTML = `
      <div class="xp-hairline" data-xp-wrap><div class="xp-hairline-fill" data-xp></div></div>

      <div class="hud-top-left">
        <div class="seal-hp">
          <div class="seal-hp-fill" data-hp-fill></div>
          <div class="seal-hp-label">道心</div>
          <div class="seal-hp-text" data-hp-text>120</div>
        </div>
        <div class="hud-realm-block">
          <div class="hud-realm-name" data-realm>凡胎境 Lv.1</div>
          <div class="hud-sub-meta" data-submeta>素衣剑客 · 云深仙镇</div>
        </div>
      </div>

      <div class="town-quick-bar pointer-on" data-town-bar style="display:none">
        ${TOWN_QUICK_TABS.map(
          (t) => `<button type="button" class="town-tab-btn" data-town-tab="${t.id}">${t.label}</button>`
        ).join("")}
        <span class="town-diff-chip" data-town-diff>普通</span>
      </div>

      <div class="quest-tracker-card pointer-on" data-quest-card style="display:none"></div>

      <div class="boss-hud" data-boss-hud style="display:none">
        <div class="boss-name" data-boss-name></div>
        <div class="boss-bar-track"><div class="boss-bar-fill" data-boss-fill></div></div>
      </div>

      <div class="hud-top-right">
        <button class="hud-action-pill is-boss pointer-on" data-hud-summon-boss style="display:none" title="敲响讨伐钟直接迎战章节首领 (B)">敲钟讨伐 (B)</button>
        <button class="hud-action-pill is-extract pointer-on" data-hud-extract style="display:none" title="满载归山并保留全部收获 (G)">满载归山 (G)</button>
        <button class="hud-pitch-pill pointer-on" data-hud-pitch title="切换镜头俯角 (V) / 滚轮缩放">视角 · 国画近景 (V)</button>
        <button class="hud-map-pill pointer-on" data-hud-fullmap title="展开山河堪舆全图 (Tab)">山河图 (Tab)</button>
        <div class="hud-pill" data-kills>斩妖 0</div>
        <div class="hud-pill" data-timer>讨伐 0%</div>
        <button class="seal-btn pointer-on" data-mute title="静音 (M)">音</button>
        <button class="seal-btn pointer-on" data-pause title="暂停/难度调节 (P)">歇</button>
      </div>

      <div class="ink-compass-wrap pointer-on" data-compass-wrap title="点击展开山河堪舆全图 (Tab)">
        <canvas class="ink-compass-canvas" data-compass width="208" height="208"></canvas>
        <div class="ink-compass-tag" data-compass-tag>云深仙镇</div>
      </div>

      <div class="notice-toast" data-notice style="display:none"></div>

      <button type="button" class="interact-pill pointer-on" data-interact-btn style="display:none"></button>

      <div class="hud-bottom-left hud-skill-dock pointer-on" data-skill-dock title="点击查看道途详情、调节难度与实时战绩 (P)">
        <div class="arts-row dock-fusions" data-fusions></div>
        <div class="dock-main-row">
          <div class="dock-slots" data-arts></div>
          <div class="dock-treasures" data-treasures></div>
        </div>
      </div>

      <div class="hud-bottom-right" data-hint>
        WASD 行云 · 停步 止水 · Space 拔剑 · E/Q 祭宝
      </div>

      <div class="full-map-overlay pointer-on" data-fullmap-overlay style="display:none">
        <div class="full-map-panel">
          <div class="full-map-head">
            <div class="full-map-title" data-fullmap-title>山河堪舆全图</div>
            <button type="button" class="pace-btn full-map-close" data-fullmap-close>× 关闭 (Tab / Esc)</button>
          </div>
          <div class="full-map-body">
            <canvas class="full-map-canvas" data-fullmap-canvas width="580" height="580"></canvas>
          </div>
          <div class="full-map-legend" data-fullmap-legend></div>
        </div>
      </div>
    `;

    this.xpHairline = this.root.querySelector("[data-xp-wrap]")!;
    this.xpFill = this.root.querySelector("[data-xp]")!;
    this.hpFill = this.root.querySelector("[data-hp-fill]")!;
    this.hpText = this.root.querySelector("[data-hp-text]")!;
    this.realmEl = this.root.querySelector("[data-realm]")!;
    this.subMetaEl = this.root.querySelector("[data-submeta]")!;
    this.townQuickBar = this.root.querySelector("[data-town-bar]")!;
    this.townDiffBadge = this.root.querySelector("[data-town-diff]")!;
    this.questCard = this.root.querySelector("[data-quest-card]")!;
    this.interactBtn = this.root.querySelector("[data-interact-btn]")!;
    this.pitchBtn = this.root.querySelector("[data-hud-pitch]")!;
    this.mapBtn = this.root.querySelector("[data-hud-fullmap]")!;
    this.timerEl = this.root.querySelector("[data-timer]")!;
    this.killEl = this.root.querySelector("[data-kills]")!;
    this.summonBtn = this.root.querySelector("[data-hud-summon-boss]")!;
    this.extractBtn = this.root.querySelector("[data-hud-extract]")!;
    this.muteBtn = this.root.querySelector("[data-mute]")!;
    this.pauseBtn = this.root.querySelector("[data-pause]")!;
    this.bossHud = this.root.querySelector("[data-boss-hud]")!;
    this.bossName = this.root.querySelector("[data-boss-name]")!;
    this.bossFill = this.root.querySelector("[data-boss-fill]")!;
    this.noticeEl = this.root.querySelector("[data-notice]")!;
    this.skillDock = this.root.querySelector("[data-skill-dock]")!;
    this.artsRow = this.root.querySelector("[data-arts]")!;
    this.fusionsRow = this.root.querySelector("[data-fusions]")!;
    this.treasuresRow = this.root.querySelector("[data-treasures]")!;
    this.stateHint = this.root.querySelector("[data-hint]")!;
    this.compassWrap = this.root.querySelector("[data-compass-wrap]")!;
    this.compassCanvas = this.root.querySelector("[data-compass]")!;
    this.compassCtx = this.compassCanvas.getContext("2d")!;
    this.compassTag = this.root.querySelector("[data-compass-tag]")!;
    this.fullMapOverlay = this.root.querySelector("[data-fullmap-overlay]")!;
    this.fullMapTitle = this.root.querySelector("[data-fullmap-title]")!;
    this.fullMapCanvas = this.root.querySelector("[data-fullmap-canvas]")!;
    this.fullMapCtx = this.fullMapCanvas.getContext("2d")!;
    this.fullMapLegend = this.root.querySelector("[data-fullmap-legend]")!;

    this.muteBtn.addEventListener("click", () => this.onToggleMute());
    this.pauseBtn.addEventListener("click", () => this.onTogglePause());
    this.summonBtn.addEventListener("click", () => this.handlers.onSummonBoss?.());
    this.extractBtn.addEventListener("click", () => this.handlers.onExtract?.());
    this.pitchBtn.addEventListener("click", () => this.handlers.onCycleCameraPitch?.());
    this.mapBtn.addEventListener("click", () => this.handlers.onToggleFullMap?.());
    this.interactBtn.addEventListener("click", () => this.handlers.onInteract?.());
    this.compassWrap.addEventListener("click", () => this.handlers.onToggleFullMap?.());
    this.root.querySelector("[data-fullmap-close]")?.addEventListener("click", () => this.handlers.onToggleFullMap?.());
    this.fullMapOverlay.addEventListener("click", (e) => {
      if (e.target === this.fullMapOverlay) this.handlers.onToggleFullMap?.();
    });
    this.townQuickBar.querySelectorAll("[data-town-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.handlers.onOpenTownTab?.((btn as HTMLElement).dataset.townTab as CavePanelTab);
      });
    });
    this.skillDock.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-cast-treasure]")) return;
      if (this.currentMode === "playing") {
        this.onTogglePause();
      }
    });
    this.fullMapCanvas.addEventListener("click", (e) => this.handleFullMapClick(e));
  }

  private handleFullMapClick(e: MouseEvent): void {
    const md = this.lastMapData;
    const c = this.lastCompass;
    if (!md || !c || !md.isTown) return;
    const rect = this.fullMapCanvas.getBoundingClientRect();
    const cx = this.fullMapCanvas.width * 0.5;
    const cy = this.fullMapCanvas.height * 0.5;
    const mapR = 236;
    const scale = mapR / c.arenaRadius;
    const mx = ((e.clientX - rect.left) / rect.width) * this.fullMapCanvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * this.fullMapCanvas.height;

    if (md.portal) {
      const px = cx + md.portal.x * scale;
      const py = cy + md.portal.z * scale;
      if (Math.hypot(mx - px, my - py) <= 28) {
        this.handlers.onTownMapPortalClick?.();
        return;
      }
    }
    for (const npc of md.npcs) {
      const nx = cx + npc.x * scale;
      const ny = cy + npc.z * scale;
      if (Math.hypot(mx - nx, my - ny) <= 24) {
        this.handlers.onTownMapNpcClick?.(npc.id);
        return;
      }
    }
  }

  private renderDockSlot(
    item: HudSnapshot["mainArt"] | null,
    slotKind: "main" | "sub" | "passive"
  ): string {
    const emptyLabel = slotKind === "sub" ? "辅" : slotKind === "passive" ? "心" : "主";
    if (!item) {
      return `<div class="skill-slot is-empty" data-slot-kind="${slotKind}"><span>${emptyLabel}</span></div>`;
    }
    const isMax = item.level >= item.maxLevel;
    const def = ARTS_DATA[item.id];
    const tip = `${item.name} Lv.${item.level}/${item.maxLevel} — ${item.levelNote || def?.summary || item.summary}`;
    const pips = Array.from({ length: item.maxLevel }, (_, idx) =>
      `<i class="slot-pip${idx < item.level ? " on" : ""}${isMax ? " gold" : ""}"></i>`
    ).join("");
    return `
      <div class="skill-slot is-filled${isMax ? " is-max" : ""}" data-slot-kind="${slotKind}" data-skill-id="${item.id}" style="--scol:${item.color}" title="${tip.replace(/"/g, "&quot;")}">
        ${renderSkillIcon(item.id, { size: 26, color: item.color, golden: isMax })}
        <span class="slot-name">${item.name.slice(0, 2)}</span>
        <span class="slot-pips">${pips}</span>
        <span class="slot-lv">${isMax ? "满" : item.level}</span>
      </div>
    `;
  }

  render(snap: HudSnapshot): void {
    this.currentMode = snap.mode;
    const isTown = snap.mode === "town";
    const visible =
      (isTown && !snap.townPanelOpen) ||
      snap.mode === "playing" ||
      snap.mode === "levelup" ||
      snap.mode === "encounter" ||
      snap.mode === "paused";
    this.root.style.display = visible ? "block" : "none";
    if (!visible) return;

    this.lastMapData = snap.mapOverlayData;
    this.lastCompass = snap.compass;

    this.xpHairline.style.display = isTown ? "none" : "block";
    this.xpFill.style.width = `${(snap.xpRatio * 100).toFixed(1)}%`;
    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    this.hpFill.style.height = `${hpPct.toFixed(1)}%`;
    this.hpText.textContent = `${Math.ceil(snap.hp)}`;

    if (isTown) {
      this.realmEl.textContent = `【${snap.rpgRealmName}】Lv.${snap.level} · 云深仙镇`;
      this.subMetaEl.textContent = `${snap.formName} · ${snap.currentRegionName || "中央广场"} · 战力 ${snap.combatPower}`;
      this.townQuickBar.style.display = "flex";
      this.townDiffBadge.textContent = snap.difficultyName;
      this.killEl.style.display = "none";
      this.timerEl.style.display = "none";
      this.summonBtn.style.display = "none";
      this.extractBtn.style.display = "none";
      this.pauseBtn.style.display = "none";
      this.bossHud.style.display = "none";
      this.skillDock.style.display = "none";
    } else {
      this.townQuickBar.style.display = "none";
      this.killEl.style.display = "inline-flex";
      this.timerEl.style.display = "inline-flex";
      this.pauseBtn.style.display = "inline-flex";
      this.skillDock.style.display = "flex";

      const modeTitle =
        snap.runKind === "secret_realm"
          ? `秘境·${snap.secretRealmName}`
          : snap.runKind === "tribulation"
            ? `渡劫·${snap.rpgRealmName}`
            : snap.stageName;
      this.realmEl.textContent = `【${snap.rpgRealmName}】Lv.${snap.level} · ${modeTitle}`;
      const stateLabel =
        snap.playerState === "meditating"
          ? "止水"
          : snap.playerState === "moving"
            ? "行云"
            : snap.playerState === "dashing"
              ? "御风"
              : "凝神";
      this.subMetaEl.textContent = `${snap.formName} · ${snap.difficultyName} · ${stateLabel} · 剑意 ${Math.round(snap.swordIntent * 100)}%${snap.revivesLeft > 0 ? ` · 涅槃×${snap.revivesLeft}` : ""}`;
      this.killEl.textContent = `斩妖 ${snap.kills}`;

      const bossActive = snap.tribulation.active && snap.tribulation.bossKind !== "none";
      if (snap.runKind === "secret_realm") {
        this.timerEl.textContent = `第 ${snap.secretWave} 波 · 经验×${snap.secretXpMult.toFixed(1)}`;
        this.summonBtn.style.display = "none";
        this.extractBtn.style.display = snap.mode === "playing" ? "inline-flex" : "none";
      } else if (snap.runKind === "tribulation") {
        this.timerEl.textContent = `天劫 ${formatTime(snap.wallElapsed)}`;
        this.summonBtn.style.display = "none";
        this.extractBtn.style.display = "none";
      } else {
        this.timerEl.textContent = bossActive
          ? `首领激战`
          : `讨伐 ${Math.round(snap.subjugationPct * 100)}%`;
        this.summonBtn.style.display = snap.mode === "playing" && snap.bossReadyToSummon && !bossActive ? "inline-flex" : "none";
        this.extractBtn.style.display = "none";
      }

      if (bossActive) {
        this.bossHud.style.display = "block";
        this.bossName.textContent = `${snap.tribulation.bossName}${snap.tribulation.bossPhase > 1 ? ` · 第${snap.tribulation.bossPhase}劫` : ""}`;
        this.bossFill.style.width = `${((snap.tribulation.bossHp / Math.max(1, snap.tribulation.bossMaxHp)) * 100).toFixed(1)}%`;
      } else {
        this.bossHud.style.display = "none";
      }
    }

    this.pitchBtn.textContent = `视角 · ${snap.cameraPitchLabel ?? "国画近景"} (V)`;
    this.mapBtn.style.display = isTown || snap.mode === "playing" ? "inline-flex" : "none";
    this.muteBtn.textContent = snap.muted ? "静" : "音";
    this.pauseBtn.textContent = snap.mode === "paused" ? "续" : "歇";

    const bossActiveForNotice = !isTown && snap.tribulation.active && snap.tribulation.bossKind !== "none";
    const hideRedundantBossNotice = bossActiveForNotice && snap.noticeText === snap.tribulation.title;
    if (snap.noticeTimer > 0 && snap.noticeText && !hideRedundantBossNotice) {
      this.noticeEl.style.display = "block";
      this.noticeEl.textContent = snap.noticeText;
      this.noticeEl.style.opacity = `${Math.min(1, snap.noticeTimer * 1.4).toFixed(2)}`;
    } else {
      this.noticeEl.style.display = "none";
    }

    // Main Story Quest Tracker Card (visible in Town & Playing)
    const showQuest = (isTown || snap.mode === "playing") && Boolean(snap.questTracker) && !snap.fullMapOpen;
    this.questCard.style.display = showQuest ? "block" : "none";
    if (showQuest && snap.questTracker) {
      const qt = snap.questTracker;
      const qSig = [
        isTown ? 1 : 0,
        qt.questId,
        qt.ready ? 1 : 0,
        qt.objectives.map((o) => `${o.current}/${o.target}`).join(","),
      ].join("|");
      if (qSig !== this.lastQuestSig) {
        this.lastQuestSig = qSig;
        this.questCard.classList.toggle("is-ready", qt.ready);
        this.questCard.innerHTML = `
          <div class="qt-head">
            <span class="qt-tag">主线 ${qt.index}/${qt.totalQuests}</span>
            <span class="qt-status${qt.ready ? " ready" : ""}">${qt.ready ? "可交付" : "进行中"}</span>
          </div>
          <div class="qt-title">${qt.title}</div>
          <div class="qt-objs">
            ${qt.objectives
              .map(
                (o) => `<div class="qt-obj${o.done ? " done" : ""}"><span>${o.done ? "✓" : "·"} ${o.label}</span><b>${Math.min(o.current, o.target)}/${o.target}</b></div>`
              )
              .join("")}
          </div>
          ${
            qt.ready
              ? isTown
                ? `<button type="button" class="qt-btn is-gold" data-tracker-claim>交付主线 · 领取赐宝</button>`
                : `<div class="qt-ready-hint">目标已达成 · 回镇找玄机长老领奖</div>`
              : isTown
                ? `<button type="button" class="qt-btn" data-tracker-go>${qt.targetMode === "town" ? "前往炼器炉" : "前往目标"}</button>`
                : ""
          }
        `;
        this.questCard.querySelector("[data-tracker-claim]")?.addEventListener("click", () => {
          this.handlers.onClaimQuest?.();
        });
        this.questCard.querySelector("[data-tracker-go]")?.addEventListener("click", () => {
          this.handlers.onOpenQuestTarget?.();
        });
      }
    } else {
      this.lastQuestSig = "";
    }

    // Bottom-Center Context Interact Pill ([F])
    const showInteract =
      Boolean(snap.interactTarget) &&
      !snap.activeDialogue &&
      !snap.fullMapOpen &&
      !snap.townPanelOpen &&
      (isTown || snap.mode === "playing");
    this.interactBtn.style.display = showInteract ? "inline-flex" : "none";
    if (showInteract && snap.interactTarget) {
      const it = snap.interactTarget;
      const iSig = `${it.id}|${it.label}|${it.subLabel ?? ""}`;
      if (iSig !== this.lastInteractSig) {
        this.lastInteractSig = iSig;
        this.interactBtn.style.setProperty("--icol", it.color);
        this.interactBtn.innerHTML = `<span class="ip-key">F</span><span class="ip-texts"><b>${it.label}</b>${it.subLabel ? `<em>${it.subLabel}</em>` : ""}</span>`;
      }
    } else {
      this.lastInteractSig = "";
    }

    if (!isTown) {
      const dockSig = [
        `${snap.mainArt.id}:${snap.mainArt.level}`,
        snap.subArts.map((a) => `${a.id}:${a.level}`).join(","),
        snap.passives.map((a) => `${a.id}:${a.level}`).join(","),
        snap.fusions.map((f) => f.id).join(","),
      ].join("|");
      if (dockSig !== this.lastDockSig) {
        this.lastDockSig = dockSig;
        this.fusionsRow.innerHTML = snap.fusions
          .map(
            (f) =>
              `<div class="fusion-badge" style="border-color:${f.color}" title="${f.description.replace(/"/g, "&quot;")}">${renderSkillIcon(f.id, { size: 17, color: f.color, golden: true })}<span>合道 · 《${f.name}》</span></div>`
          )
          .join("");

        const subSlots = [0, 1, 2, 3].map((i) => this.renderDockSlot(snap.subArts[i] ?? null, "sub")).join("");
        const passiveSlots = [0, 1, 2].map((i) => this.renderDockSlot(snap.passives[i] ?? null, "passive")).join("");
        this.artsRow.innerHTML = `
          ${this.renderDockSlot(snap.mainArt, "main")}
          <span class="dock-sep"></span>
          ${subSlots}
          <span class="dock-sep"></span>
          ${passiveSlots}
        `;
      }

      const tSig = snap.equippedTreasures
        .map((t) => (t ? `${t.id}:${t.stars}:${Math.ceil(t.cdLeft * 2)}` : "empty"))
        .join("|");
      if (tSig !== this.lastTreasureSig) {
        this.lastTreasureSig = tSig;
        this.treasuresRow.innerHTML = ([0, 1] as const)
          .map((idx) => {
            const t = snap.equippedTreasures[idx];
            const keyLabel = idx === 0 ? "E" : "Q";
            if (!t) {
              return `<div class="treasure-hud-slot is-empty"><span>${keyLabel}</span><em>空</em></div>`;
            }
            const ready = t.cdLeft <= 0.05;
            const pct = ready ? 0 : Math.min(100, (t.cdLeft / Math.max(0.1, t.cdMax)) * 100);
            return `<button type="button" class="treasure-hud-slot${ready ? " is-ready" : " is-cd"}" data-cast-treasure="${idx}" style="--tcol:${t.color}" title="按 ${keyLabel} 或点击祭出「${t.name}」(${t.stars}★)">
              ${renderSkillIcon(t.id, { size: 28, color: t.color, golden: ready })}
              <span class="th-key">${keyLabel}</span>
              <span class="th-name">${t.name.slice(0, 2)}</span>
              ${ready ? "" : `<span class="th-cd-mask" style="height:${pct.toFixed(0)}%"></span><span class="th-cd-num">${Math.ceil(t.cdLeft)}s</span>`}
            </button>`;
          })
          .join("");
        this.treasuresRow.querySelectorAll("[data-cast-treasure]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = Number((btn as HTMLElement).dataset.castTreasure || 0) as 0 | 1;
            this.handlers.onCastTreasure?.(idx);
          });
        });
      }
    }

    if (isTown) {
      this.stateHint.textContent = "WASD 镇中漫步 · F 交谈/传送 · V 视角 · Tab 堪舆图";
    } else if (snap.mode === "paused") {
      this.stateHint.textContent = "已入禅歇 · 可调节难度与视角 · 按 P 继续";
    } else if (snap.swordIntent >= 0.99) {
      this.stateHint.textContent = "剑意圆满 · Space 拔剑 · E/Q 祭宝 · V 视角";
    } else if (snap.runKind === "secret_realm") {
      this.stateHint.textContent = "秘境刷宝中 · E/Q 祭宝 · Tab 堪舆图 · G 满载归山";
    } else {
      this.stateHint.textContent = "WASD 行云 · F 开箱/敲钟 · V 视角 · Tab 堪舆图";
    }

    this.drawCompass(snap.compass, snap.mapOverlayData, snap.currentRegionName);

    // Tab Full-Screen Translucent Ink World Map (NO Fog of War)
    const showFullMap = Boolean(snap.fullMapOpen) && (isTown || snap.mode === "playing");
    this.fullMapOverlay.style.display = showFullMap ? "flex" : "none";
    if (showFullMap && snap.mapOverlayData) {
      this.drawFullMap(snap.compass, snap.mapOverlayData);
    }
  }

  private traceRimPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, rimStyle: number, rBase: number): void {
    ctx.beginPath();
    if (rimStyle === 0) {
      ctx.arc(cx, cy, rBase, 0, Math.PI * 2);
      return;
    }
    const segs = rimStyle === 2 ? 8 : 64;
    for (let i = 0; i <= segs; i++) {
      const a = rimStyle === 2 ? (i / segs) * Math.PI * 2 + Math.PI / 8 : (i / segs) * Math.PI * 2;
      const r = getArenaRadiusAtAngle(a, rimStyle, rBase);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  private drawCompass(
    c: HudSnapshot["compass"],
    md?: MapOverlayData,
    regionName?: string
  ): void {
    const ctx = this.compassCtx;
    const W = this.compassCanvas.width;
    const H = this.compassCanvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const mapR = 78;
    const scale = mapR / c.arenaRadius;
    const isDark = c.isDarkScene;

    this.compassWrap.classList.toggle("is-dark", isDark);
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 96, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? "rgba(18, 22, 30, 0.80)" : "rgba(239, 232, 214, 0.86)";
    ctx.fill();
    ctx.strokeStyle = isDark ? "rgba(218, 180, 96, 0.62)" : "rgba(62, 54, 42, 0.52)";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.strokeStyle = isDark ? "rgba(218, 180, 96, 0.28)" : "rgba(166, 134, 62, 0.34)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    this.traceRimPath(ctx, cx, cy, c.rimStyle, mapR);
    ctx.fillStyle = md?.isTown
      ? "rgba(196, 206, 186, 0.56)"
      : c.world === "divine"
        ? "rgba(42, 58, 92, 0.62)"
        : c.world === "demon"
          ? "rgba(74, 34, 38, 0.58)"
          : c.world === "immortal"
            ? "rgba(148, 200, 198, 0.38)"
            : isDark
              ? "rgba(48, 58, 70, 0.58)"
              : "rgba(210, 202, 182, 0.58)";
    ctx.fill();
    ctx.strokeStyle = isDark ? "rgba(232, 198, 118, 0.72)" : "rgba(46, 86, 82, 0.68)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Elevated platforms & solid obstacles (always visible, NO fog of war)
    if (md) {
      for (const p of md.platforms) {
        ctx.fillStyle = isDark ? "rgba(218, 184, 108, 0.26)" : "rgba(116, 108, 90, 0.32)";
        ctx.strokeStyle = isDark ? "rgba(232, 198, 118, 0.52)" : "rgba(62, 56, 44, 0.5)";
        ctx.lineWidth = 1;
        ctx.fillRect(
          cx + (p.x - p.rx) * scale,
          cy + (p.z - p.rz) * scale,
          p.rx * 2 * scale,
          p.rz * 2 * scale
        );
        ctx.strokeRect(
          cx + (p.x - p.rx) * scale,
          cy + (p.z - p.rz) * scale,
          p.rx * 2 * scale,
          p.rz * 2 * scale
        );
      }
      ctx.fillStyle = isDark ? "rgba(26, 28, 38, 0.85)" : "rgba(72, 66, 56, 0.62)";
      for (const o of md.obstacles) {
        ctx.beginPath();
        ctx.arc(cx + o.x * scale, cy + o.z * scale, Math.max(1.8, o.radius * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = isDark ? "rgba(220, 188, 114, 0.18)" : "rgba(86, 80, 68, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - mapR * 0.9, cy);
    ctx.lineTo(cx + mapR * 0.9, cy);
    ctx.moveTo(cx, cy - mapR * 0.9);
    ctx.lineTo(cx, cy + mapR * 0.9);
    ctx.stroke();

    ctx.font = "600 13px Songti SC, Noto Serif SC, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isDark ? "rgba(235, 212, 152, 0.78)" : "rgba(62, 54, 44, 0.68)";
    ctx.fillText("北", cx, cy - 84);

    if (md?.isTown) {
      if (md.portal) {
        const px = cx + md.portal.x * scale;
        const py = cy + md.portal.z * scale;
        ctx.fillStyle = "#3DC8B8";
        ctx.beginPath();
        ctx.arc(px, py, 6.2 + Math.sin(c.elapsed * 3.5) * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#F5D98E";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      for (const npc of md.npcs) {
        const nx = cx + npc.x * scale;
        const ny = cy + npc.z * scale;
        ctx.fillStyle = npc.color;
        ctx.beginPath();
        ctx.arc(nx, ny, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FFF8E6";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        if (npc.badge) {
          ctx.fillStyle = npc.badge === "?" ? "#D9A82C" : "#D94B2B";
          ctx.font = "700 10px sans-serif";
          ctx.fillText(npc.badge, nx, ny - 8.5);
        }
      }
    }

    let hasShrine = false;
    for (const z of c.zones) {
      const mx = cx + z.x * scale;
      const my = cy + z.z * scale;
      if (z.kind === "encounter_shrine") {
        hasShrine = true;
        const pulse = 5.5 + Math.sin(c.elapsed * 5.0) * 1.4;
        ctx.fillStyle = "#E8BE48";
        ctx.beginPath();
        ctx.arc(mx, my, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#8C301E";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.strokeStyle = z.color || (isDark ? "#9DE6D8" : "#2B7A78");
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Chests on mini-compass (unopened golden/jade diamonds)
    if (md && !md.isTown) {
      for (const ch of md.chests) {
        if (ch.opened) continue;
        const x = cx + ch.x * scale;
        const y = cy + ch.z * scale;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = ch.color;
        ctx.fillRect(-3.5, -3.5, 7, 7);
        ctx.strokeStyle = "#FFF8E4";
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-3.5, -3.5, 7, 7);
        ctx.restore();
      }
      if (md.bossAltar && !c.boss) {
        const ax = cx + md.bossAltar.x * scale;
        const ay = cy + md.bossAltar.z * scale;
        ctx.fillStyle = "#E0B244";
        ctx.beginPath();
        ctx.arc(ax, ay, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#6E2818";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    if (c.boss) {
      const bx = cx + c.boss.x * scale;
      const by = cy + c.boss.z * scale;
      ctx.fillStyle = "#C83B2B";
      ctx.beginPath();
      ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F5D98E";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    const px = cx + c.playerX * scale;
    const py = cy + c.playerZ * scale;
    const ang = Math.atan2(c.facingZ, c.facingX);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(8.5, 0);
    ctx.lineTo(-5.5, -5.0);
    ctx.lineTo(-3.0, 0);
    ctx.lineTo(-5.5, 5.0);
    ctx.closePath();
    ctx.fillStyle = isDark ? "#7FEAE2" : "#1D5E5B";
    ctx.fill();
    ctx.strokeStyle = "#F6F0E0";
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    if (md?.isTown) {
      this.compassTag.textContent = `${regionName || "云深仙镇"} · 堪舆图`;
    } else {
      const pDist = Math.hypot(c.playerX, c.playerZ);
      const zoneLabel = regionName || (pDist < 36 ? "内坛" : pDist < 86 ? "中环" : "外域");
      const extra = c.boss ? ` · 妖王` : hasShrine ? ` · 奇遇` : "";
      this.compassTag.textContent = `${c.stageName} · ${zoneLabel}${extra}`;
    }
  }

  private drawFullMap(c: HudSnapshot["compass"], md: MapOverlayData): void {
    const ctx = this.fullMapCtx;
    const W = this.fullMapCanvas.width;
    const H = this.fullMapCanvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const mapR = 236;
    const scale = mapR / c.arenaRadius;
    const isDark = c.isDarkScene;

    this.fullMapTitle.textContent = md.isTown
      ? "云深仙镇 · 全镇堪舆图（点击 NPC 或传送阵直接交互）"
      : `${c.stageName} · 山河堪舆全图`;

    this.fullMapLegend.innerHTML = md.isTown
      ? `<span><i style="background:#3DC8B8"></i>山门传送阵</span><span><i style="background:#2B7A78"></i>玄机长老 (主线)</span><span><i style="background:#C86428"></i>欧冶大师 (炼器)</span><span><i style="background:#3B7BA8"></i>清微守阁人 (神通)</span><span><i style="background:#2C9688"></i>青莲丹仙 (法宝)</span>`
      : `<span><i style="background:#D8A838"></i>高台祭坛</span><span><i style="background:#3DC8B8"></i>仙玉/鎏金宝箱</span><span><i style="background:#E0B244"></i>古钟/奇遇碑</span><span><i style="background:#C83B2B"></i>镇守妖王</span><span><i style="background:#6C6355"></i>石柱/掩体</span>`;

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.fillStyle = isDark ? "#131720" : "#EAE2CE";
    ctx.fillRect(0, 0, W, H);

    // Ink scroll border rings
    ctx.strokeStyle = isDark ? "rgba(218, 180, 96, 0.32)" : "rgba(68, 60, 48, 0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Full map rim (no fog of war!)
    this.traceRimPath(ctx, cx, cy, c.rimStyle, mapR);
    ctx.fillStyle = md.isTown
      ? "rgba(208, 218, 198, 0.72)"
      : c.world === "divine"
        ? "rgba(46, 62, 98, 0.80)"
        : c.world === "demon"
          ? "rgba(78, 36, 40, 0.78)"
          : c.world === "immortal"
            ? "rgba(148, 204, 200, 0.56)"
            : isDark
              ? "rgba(50, 58, 70, 0.78)"
              : "rgba(222, 214, 194, 0.82)";
    ctx.fill();
    ctx.strokeStyle = isDark ? "rgba(232, 198, 118, 0.78)" : "rgba(46, 86, 82, 0.72)";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Subtle compass crosshairs
    ctx.strokeStyle = isDark ? "rgba(230, 198, 122, 0.14)" : "rgba(66, 58, 46, 0.14)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - mapR, cy);
    ctx.lineTo(cx + mapR, cy);
    ctx.moveTo(cx, cy - mapR);
    ctx.lineTo(cx, cy + mapR);
    ctx.stroke();

    // Cardinal direction tags
    ctx.font = `700 15px "Noto Serif SC", "Songti SC", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isDark ? "#ECD08A" : "#3E3528";
    ctx.fillText("北", cx, 32);
    ctx.fillText("南", cx, H - 30);
    ctx.fillText("西", 30, cy);
    ctx.fillText("东", W - 30, cy);

    // Platforms with labels
    for (const p of md.platforms) {
      const px = cx + (p.x - p.rx) * scale;
      const py = cy + (p.z - p.rz) * scale;
      const pw = p.rx * 2 * scale;
      const ph = p.rz * 2 * scale;
      ctx.fillStyle = isDark ? "rgba(218, 184, 108, 0.25)" : "rgba(136, 126, 102, 0.32)";
      ctx.strokeStyle = isDark ? "rgba(240, 204, 120, 0.72)" : "rgba(74, 62, 46, 0.65)";
      ctx.lineWidth = 1.8;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
      ctx.fillStyle = isDark ? "#F5E6BE" : "#2E271E";
      ctx.font = `600 12px "Noto Serif SC", "Songti SC", serif`;
      ctx.fillText(p.name, cx + p.x * scale, py - 11);
    }

    // Solid obstacles
    ctx.fillStyle = isDark ? "rgba(20, 22, 32, 0.88)" : "rgba(78, 70, 58, 0.72)";
    for (const o of md.obstacles) {
      ctx.beginPath();
      ctx.arc(cx + o.x * scale, cy + o.z * scale, Math.max(3.6, o.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Regions (faint calligraphy watermarks)
    for (const r of md.regions) {
      if (md.platforms.some((p) => Math.hypot(p.x - r.x, p.z - r.z) < 8)) continue;
      ctx.fillStyle = isDark ? "rgba(240, 224, 184, 0.45)" : "rgba(62, 54, 42, 0.42)";
      ctx.font = `600 12px "Noto Serif SC", "Songti SC", serif`;
      ctx.fillText(r.name, cx + r.x * scale, cy + r.z * scale + 26);
    }

    // Breakables (subtle tiny specks in combat)
    if (!md.isTown) {
      for (const b of md.breakables) {
        if (b.broken) continue;
        ctx.fillStyle = "rgba(214, 174, 88, 0.68)";
        ctx.beginPath();
        ctx.arc(cx + b.x * scale, cy + b.z * scale, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Special zones
    for (const z of c.zones) {
      const zx = cx + z.x * scale;
      const zy = cy + z.z * scale;
      ctx.strokeStyle = z.color || "#2B7A78";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(zx, zy, z.kind === "encounter_shrine" ? 9 : 7, 0, Math.PI * 2);
      ctx.stroke();
      if (z.kind === "encounter_shrine") {
        ctx.fillStyle = "#E8BE48";
        ctx.fill();
        ctx.fillStyle = "#2E1C0E";
        ctx.font = `700 11px "Noto Serif SC", serif`;
        ctx.fillText("奇", zx, zy + 0.5);
      }
    }

    // Chests
    if (!md.isTown) {
      for (const ch of md.chests) {
        const x = cx + ch.x * scale;
        const y = cy + ch.z * scale;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = ch.opened ? "#6A655E" : ch.color;
        ctx.fillRect(-7, -7, 14, 14);
        ctx.strokeStyle = ch.opened ? "#A8A29A" : "#FFF8E4";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();
        if (!ch.opened) {
          ctx.fillStyle = isDark ? "#FFE8A8" : "#2E2414";
          ctx.font = `600 11px "Noto Serif SC", serif`;
          const hostPlat = md.platforms.find(
            (p) => Math.abs(ch.x - p.x) < p.rx && Math.abs(ch.z - p.z) < p.rz
          );
          const labelY = hostPlat ? cy + (hostPlat.z + hostPlat.rz) * scale + 13 : y + 16;
          ctx.fillText(ch.tier === "jade" ? "仙玉箱" : ch.tier === "gilt" ? "鎏金箱" : "青铜匣", x, labelY);
        }
      }
      if (md.bossAltar) {
        const ax = cx + md.bossAltar.x * scale;
        const ay = cy + md.bossAltar.z * scale;
        ctx.fillStyle = "#E0B244";
        ctx.beginPath();
        ctx.arc(ax, ay, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#6E2818";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = "#2E1A0C";
        ctx.font = `700 11px "Noto Serif SC", serif`;
        ctx.fillText("钟", ax, ay + 0.5);
      }
    }

    // Town portal & NPCs
    if (md.isTown) {
      if (md.portal) {
        const px = cx + md.portal.x * scale;
        const py = cy + md.portal.z * scale;
        ctx.fillStyle = "rgba(61, 200, 184, 0.78)";
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#F5D98E";
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.fillStyle = "#162428";
        ctx.font = `700 12px "Noto Serif SC", serif`;
        ctx.fillText("传送阵", px, py + 0.5);
      }
      for (const npc of md.npcs) {
        const nx = cx + npc.x * scale;
        const ny = cy + npc.z * scale;
        ctx.fillStyle = npc.color;
        ctx.beginPath();
        ctx.arc(nx, ny, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FFF8E6";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#FFFDF6";
        ctx.font = `700 11px "Noto Serif SC", serif`;
        ctx.fillText(npc.name.slice(0, 1), nx, ny + 0.5);

        ctx.fillStyle = "#1E2226";
        ctx.font = `700 12px "Noto Serif SC", serif`;
        ctx.fillText(`${npc.name}`, nx, ny + 20);
        if (npc.badge) {
          ctx.fillStyle = npc.badge === "?" ? "#D9A82C" : "#D94B2B";
          ctx.beginPath();
          ctx.arc(nx + 10, ny - 10, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = npc.badge === "?" ? "#1E1912" : "#FFF8E6";
          ctx.font = `700 11px sans-serif`;
          ctx.fillText(npc.badge, nx + 10, ny - 9.5);
        }
      }
    }

    // Active boss
    if (c.boss) {
      const bx = cx + c.boss.x * scale;
      const by = cy + c.boss.z * scale;
      ctx.fillStyle = "#C83B2B";
      ctx.beginPath();
      ctx.arc(bx, by, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F5D98E";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = "#FFF0C8";
      ctx.font = `700 12px "Noto Serif SC", serif`;
      ctx.fillText(c.boss.name, bx, by - 18);
    }

    // Player arrow
    const px = cx + c.playerX * scale;
    const py = cy + c.playerZ * scale;
    const ang = Math.atan2(c.facingZ, c.facingX);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fillStyle = isDark ? "#7FEAE2" : "#1D5E5B";
    ctx.fill();
    ctx.strokeStyle = "#FFF8E6";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
