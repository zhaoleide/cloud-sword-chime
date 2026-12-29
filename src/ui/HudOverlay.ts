import { ARTS_DATA } from "../data/artsData";
import { getLandRadiusAtAngle } from "../data/stagesData";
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
  onCycleQualityPreset?: () => void;
  onInteract?: () => void;
  onClaimQuest?: () => void;
  onOpenQuestTarget?: () => void;
  onToggleFullMap?: () => void;
  onTownMapNpcClick?: (id: NpcId) => void;
  onTownMapPortalClick?: () => void;
  onToggleSwordFlight?: () => void;
  onMapTeleport?: (x: number, z: number, label: string) => void;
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
  private readonly flightBtn: HTMLButtonElement;
  private readonly qualityBtn: HTMLButtonElement;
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
        <button class="hud-flight-pill pointer-on" data-hud-flight title="御剑疾行 · 2.3倍速乘风掠海 (C 切换 / Shift 长按)">御剑 (C)</button>
        <button class="hud-quality-pill pointer-on" data-hud-quality title="切换画质档位（流畅 / 均衡 / 极致）">画质 · 均衡 · 60 FPS</button>
        <button class="hud-pitch-pill pointer-on" data-hud-pitch title="切换镜头俯角 (V) / 滚轮缩放">视角 · 国画近景 (V)</button>
        <button class="hud-map-pill pointer-on" data-hud-fullmap title="展开山河沧溟全图 (Tab)">山河图 (Tab)</button>
        <div class="hud-pill" data-kills>斩妖 0</div>
        <div class="hud-pill" data-timer>讨伐 0%</div>
        <button class="seal-btn pointer-on" data-mute title="静音 (M)">音</button>
        <button class="seal-btn pointer-on" data-pause title="暂停/难度调节 (P)">歇</button>
      </div>

      <div class="ink-compass-wrap pointer-on" data-compass-wrap title="点击展开山河沧溟全图 (Tab)">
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
        WASD 行云 · C/Shift 御剑 · F 探洞/开箱 · Tab 山河图
      </div>

      <div class="full-map-overlay pointer-on" data-fullmap-overlay style="display:none">
        <div class="full-map-panel">
          <div class="full-map-head">
            <div class="full-map-title" data-fullmap-title>山河沧溟全图</div>
            <button type="button" class="pace-btn full-map-close" data-fullmap-close>× 关闭 (Tab / Esc)</button>
          </div>
          <div class="full-map-body">
            <canvas class="full-map-canvas" data-fullmap-canvas width="660" height="660"></canvas>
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
    this.flightBtn = this.root.querySelector("[data-hud-flight]")!;
    this.qualityBtn = this.root.querySelector("[data-hud-quality]")!;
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
    this.flightBtn.addEventListener("click", () => this.handlers.onToggleSwordFlight?.());
    this.qualityBtn.addEventListener("click", () => this.handlers.onCycleQualityPreset?.());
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
    if (!md || !c) return;
    const rect = this.fullMapCanvas.getBoundingClientRect();
    const cx = this.fullMapCanvas.width * 0.5;
    const cy = this.fullMapCanvas.height * 0.5;
    const mapR = 268;
    const scale = mapR / c.arenaRadius;
    const mx = ((e.clientX - rect.left) / rect.width) * this.fullMapCanvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * this.fullMapCanvas.height;

    if (md.isTown) {
      if (md.portal) {
        const px = cx + md.portal.x * scale;
        const py = cy + md.portal.z * scale;
        if (Math.hypot(mx - px, my - py) <= 24) {
          this.handlers.onTownMapPortalClick?.();
          return;
        }
      }
      for (const npc of md.npcs) {
        const nx = cx + npc.x * scale;
        const ny = cy + npc.z * scale;
        if (Math.hypot(mx - nx, my - ny) <= 18) {
          this.handlers.onTownMapNpcClick?.(npc.id);
          return;
        }
      }
    }

    // Priority 3: Secret caves (teleport to entrance!)
    for (const cave of md.caves) {
      const cvx = cx + cave.x * scale;
      const cvy = cy + cave.z * scale;
      if (Math.hypot(mx - cvx, my - cvy) <= 26) {
        this.handlers.onMapTeleport?.(cave.x, cave.z, cave.name);
        return;
      }
    }
    // Priority 4: Named regions
    for (const reg of md.regions) {
      const rx = cx + reg.x * scale;
      const ry = cy + reg.z * scale;
      if (Math.hypot(mx - rx, my - ry) <= 34) {
        this.handlers.onMapTeleport?.(reg.x, reg.z, reg.name);
        return;
      }
    }
    // Priority 5: Any platform / pier deck
    for (const p of md.platforms) {
      const px = cx + (p.x - p.rx) * scale;
      const py = cy + (p.z - p.rz) * scale;
      const pw = Math.max(20, p.rx * 2 * scale);
      const ph = Math.max(20, p.rz * 2 * scale);
      if (mx >= px - 6 && mx <= px + pw + 6 && my >= py - 6 && my <= py + ph + 6) {
        this.handlers.onMapTeleport?.(p.x, p.z, p.name);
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

    this.flightBtn.style.display = isTown || snap.mode === "playing" ? "inline-flex" : "none";
    this.flightBtn.classList.toggle("is-active", Boolean(snap.swordFlight));
    this.flightBtn.textContent = snap.swordFlight ? "御剑中 (C)" : "御剑 (C)";
    this.qualityBtn.textContent = `画质 · ${snap.qualityLabel ?? "均衡"} · ${Math.max(1, Math.round(snap.fps || 60))} FPS`;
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
      this.stateHint.textContent = "WASD 镇中漫步 · C/Shift 御剑 · F 交谈/探洞 · Tab 山河图";
    } else if (snap.mode === "paused") {
      this.stateHint.textContent = "已入禅歇 · 可调节难度与视角 · 按 P 继续";
    } else if (snap.swordIntent >= 0.99) {
      this.stateHint.textContent = "剑意圆满 · Space 拔剑 · E/Q 祭宝 · C 御剑";
    } else if (snap.runKind === "secret_realm") {
      this.stateHint.textContent = "秘境刷宝中 · C/Shift 御剑 · Tab 缩地 · G 归山";
    } else {
      this.stateHint.textContent = "WASD 行云 · C/Shift 御剑 · F 探洞/开箱 · Tab 山河图";
    }

    this.drawCompass(snap.compass, snap.mapOverlayData, snap.currentRegionName);

    // Tab Full-Screen Translucent Ink World Map (strictly NO Fog of War)
    const showFullMap = Boolean(snap.fullMapOpen) && (isTown || snap.mode === "playing");
    this.fullMapOverlay.style.display = showFullMap ? "flex" : "none";
    if (showFullMap && snap.mapOverlayData) {
      this.drawFullMap(snap.compass, snap.mapOverlayData);
    }
  }

  private traceRimPath(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rimStyle: number,
    rBase: number,
    hasBay = true
  ): void {
    ctx.beginPath();
    const segs = 96;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const r = getLandRadiusAtAngle(a, rimStyle, rBase, hasBay);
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
    const hasBay = md?.hasCoastalBay ?? true;

    this.compassWrap.classList.toggle("is-dark", isDark);
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    // Outer ocean fill inside circular compass bezel
    ctx.beginPath();
    ctx.arc(cx, cy, 94, 0, Math.PI * 2);
    ctx.fillStyle = md?.oceanColor ?? (isDark ? "#18243E" : "#2D6C7C");
    ctx.fill();
    ctx.strokeStyle = isDark ? "rgba(218, 180, 96, 0.72)" : "rgba(62, 54, 42, 0.62)";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Continent silhouette with SE Cangming bay & surf highlight
    this.traceRimPath(ctx, cx, cy, c.rimStyle, mapR, hasBay);
    ctx.fillStyle = md?.isTown
      ? "rgba(220, 224, 206, 0.96)"
      : c.world === "divine"
        ? "rgba(44, 62, 98, 0.94)"
        : c.world === "demon"
          ? "rgba(76, 36, 40, 0.94)"
          : c.world === "immortal"
            ? "rgba(156, 206, 202, 0.92)"
            : isDark
              ? "rgba(52, 60, 72, 0.94)"
              : "rgba(226, 218, 198, 0.96)";
    ctx.fill();
    ctx.strokeStyle = "rgba(232, 244, 242, 0.85)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Platforms, piers & major landmarks (always visible, NO Fog of War)
    if (md) {
      for (const p of md.platforms) {
        ctx.fillStyle = p.style === "pier" ? "#B8844A" : isDark ? "rgba(218, 184, 108, 0.42)" : "rgba(130, 120, 100, 0.48)";
        ctx.fillRect(
          cx + (p.x - p.rx) * scale,
          cy + (p.z - p.rz) * scale,
          Math.max(2.5, p.rx * 2 * scale),
          Math.max(2.5, p.rz * 2 * scale)
        );
      }
      // Caves
      for (const cave of md.caves) {
        ctx.fillStyle = cave.explored ? "#889A98" : cave.color;
        ctx.beginPath();
        ctx.arc(cx + cave.x * scale, cy + cave.z * scale, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cliffs
      ctx.fillStyle = isDark ? "rgba(18, 22, 32, 0.85)" : "rgba(82, 80, 72, 0.72)";
      for (const lm of md.landmarks) {
        if (lm.kind === "cliff") {
          ctx.beginPath();
          ctx.arc(cx + lm.x * scale, cy + lm.z * scale, Math.max(2.0, lm.radius * scale * 0.85), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.font = "600 12px Songti SC, Noto Serif SC, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 248, 226, 0.9)";
    ctx.fillText("北", cx, cy - 84);

    if (md?.isTown) {
      if (md.portal) {
        const px = cx + md.portal.x * scale;
        const py = cy + md.portal.z * scale;
        ctx.fillStyle = "#3DC8B8";
        ctx.beginPath();
        ctx.arc(px, py, 4.6 + Math.sin(c.elapsed * 3.5) * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#F5D98E";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      for (const npc of md.npcs) {
        const nx = cx + npc.x * scale;
        const ny = cy + npc.z * scale;
        ctx.fillStyle = npc.color;
        ctx.beginPath();
        ctx.arc(nx, ny, 3.0, 0, Math.PI * 2);
        ctx.fill();
        if (npc.badge) {
          ctx.fillStyle = npc.badge === "?" ? "#F0C84A" : "#E0482A";
          ctx.beginPath();
          ctx.arc(nx + 4, ny - 4, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    let hasShrine = false;
    for (const z of c.zones) {
      const mx = cx + z.x * scale;
      const my = cy + z.z * scale;
      if (z.kind === "encounter_shrine") {
        hasShrine = true;
        ctx.fillStyle = "#E8BE48";
        ctx.beginPath();
        ctx.arc(mx, my, 4.6 + Math.sin(c.elapsed * 5.0) * 1.0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = z.color || "#2B7A78";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, 3.0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (md && !md.isTown) {
      for (const ch of md.chests) {
        if (ch.opened) continue;
        const x = cx + ch.x * scale;
        const y = cy + ch.z * scale;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = ch.color;
        ctx.fillRect(-2.8, -2.8, 5.6, 5.6);
        ctx.restore();
      }
      if (md.bossAltar && !c.boss) {
        ctx.fillStyle = "#E0B244";
        ctx.beginPath();
        ctx.arc(cx + md.bossAltar.x * scale, cy + md.bossAltar.z * scale, 4.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (c.boss) {
      ctx.fillStyle = "#C83B2B";
      ctx.beginPath();
      ctx.arc(cx + c.boss.x * scale, cy + c.boss.z * scale, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F5D98E";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Player arrow
    const px = cx + c.playerX * scale;
    const py = cy + c.playerZ * scale;
    const ang = Math.atan2(c.facingZ, c.facingX);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(-4.8, -4.4);
    ctx.lineTo(-2.4, 0);
    ctx.lineTo(-4.8, 4.4);
    ctx.closePath();
    ctx.fillStyle = isDark ? "#7FEAE2" : "#1D5E5B";
    ctx.fill();
    ctx.strokeStyle = "#F6F0E0";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    if (md?.isTown) {
      this.compassTag.textContent = `${regionName || "云深仙镇"} · 山海图`;
    } else {
      const zoneLabel = regionName || c.stageName;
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
    const mapR = 268;
    const scale = mapR / c.arenaRadius;
    const isDark = c.isDarkScene;
    const hasBay = md.hasCoastalBay;

    this.fullMapTitle.textContent = md.isTown
      ? "云深仙镇 · 山海全镇堪舆图（点击 NPC、秘洞、栈道或城区神行直达）"
      : `${c.stageName} · 山河沧溟全图（点击任意大区或秘洞神行缩地）`;

    this.fullMapLegend.innerHTML =
      `<span><i style="background:${md.oceanColor}"></i>沧溟海湾</span>` +
      `<span><i style="background:#B8844A"></i>临海栈道</span>` +
      `<span><i style="background:#565A58"></i>绝壁山崖</span>` +
      `<span><i style="background:#A6E0DC"></i>瀑布飞泉</span>` +
      `<span><i style="background:#C86428"></i>殿宇宝塔</span>` +
      `<span><i style="background:#43D2C4"></i>山崖秘洞</span>` +
      `<span><i style="background:#E0B44A"></i>古宝箱/古钟</span>` +
      (md.isTown ? `<span><i style="background:#3DC8B8"></i>山门传送阵</span>` : `<span><i style="background:#C83B2B"></i>镇守妖王</span>`);

    ctx.clearRect(0, 0, W, H);
    ctx.save();

    // 1. Surrounding ocean sea canvas with subtle ink wave striations
    ctx.fillStyle = md.oceanColor || "#2A6676";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(220, 238, 240, 0.14)";
    ctx.lineWidth = 1.2;
    for (let wy = 24; wy < H; wy += 28) {
      ctx.beginPath();
      for (let wx = 0; wx <= W; wx += 24) {
        const y = wy + Math.sin(wx * 0.03 + wy * 0.1) * 4;
        if (wx === 0) ctx.moveTo(wx, y);
        else ctx.lineTo(wx, y);
      }
      ctx.stroke();
    }

    // Outer scroll border
    ctx.strokeStyle = "rgba(240, 214, 148, 0.48)";
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // 2. Continent silhouette with carved SE coastal bay + glowing white surf shoreline
    this.traceRimPath(ctx, cx, cy, c.rimStyle, mapR, hasBay);
    ctx.fillStyle = md.isTown
      ? "#DCE1CE"
      : c.world === "divine"
        ? "#2D3E63"
        : c.world === "demon"
          ? "#4B262B"
          : c.world === "immortal"
            ? "#9ACBC7"
            : isDark
              ? "#343D4B"
              : "#E2DAC4";
    ctx.fill();
    ctx.strokeStyle = "rgba(232, 244, 242, 0.90)";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(44, 72, 74, 0.65)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle sea name inside NE bay cavity
    ctx.save();
    ctx.font = `italic 600 13px "Noto Serif SC", "Songti SC", serif`;
    ctx.fillStyle = "rgba(232, 244, 244, 0.78)";
    ctx.textAlign = "center";
    ctx.fillText("沧溟海湾", cx + (md.isTown ? 118 : 225) * scale, cy - (md.isTown ? 118 : 225) * scale);
    ctx.restore();

    // Cardinal markers
    ctx.font = `700 15px "Noto Serif SC", "Songti SC", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#F5E4B8";
    ctx.fillText("北", cx, 26);
    ctx.fillText("南", cx, H - 24);
    ctx.fillText("西", 26, cy);
    ctx.fillText("东", W - 26, cy);

    // 3. Elevated stone platforms, arched bridges & warm timber coastal piers stretching over the bay!
    for (const p of md.platforms) {
      const px = cx + (p.x - p.rx) * scale;
      const py = cy + (p.z - p.rz) * scale;
      const pw = Math.max(8, p.rx * 2 * scale);
      const ph = Math.max(8, p.rz * 2 * scale);
      if (p.style === "pier") {
        ctx.fillStyle = "#B8844A";
        ctx.strokeStyle = "#F5DFAD";
        ctx.lineWidth = 1.5;
      } else if (p.style === "bridge") {
        ctx.fillStyle = isDark ? "rgba(196, 162, 92, 0.65)" : "rgba(168, 128, 72, 0.72)";
        ctx.strokeStyle = "#FFF0C2";
        ctx.lineWidth = 1.4;
      } else if (p.style === "cliff_terrace") {
        ctx.fillStyle = isDark ? "rgba(116, 128, 152, 0.55)" : "rgba(128, 126, 112, 0.52)";
        ctx.strokeStyle = isDark ? "rgba(232, 198, 118, 0.72)" : "rgba(62, 60, 50, 0.68)";
        ctx.lineWidth = 1.5;
      } else {
        ctx.fillStyle = isDark ? "rgba(218, 184, 108, 0.30)" : "rgba(148, 136, 112, 0.44)";
        ctx.strokeStyle = isDark ? "rgba(240, 204, 120, 0.72)" : "rgba(74, 62, 46, 0.68)";
        ctx.lineWidth = 1.4;
      }
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
    }

    // 4. Waterfalls (bright cyan streaks)
    for (const wf of md.waterfalls) {
      const wx = cx + wf.x * scale;
      const wy = cy + wf.z * scale;
      ctx.fillStyle = "#8EE6E0";
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(wx, wy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Landmarks: Cliffs, Palaces, Pagodas, Pavilions, Lighthouse, Corridors, Fortress Walls, Watchtowers, Ruins
    for (const lm of md.landmarks) {
      const lx = cx + lm.x * scale;
      const ly = cy + lm.z * scale;
      if (lm.kind === "cliff") {
        const s = Math.max(5.5, lm.radius * scale * 0.95);
        ctx.fillStyle = isDark ? "rgba(22, 26, 38, 0.85)" : "rgba(78, 78, 70, 0.78)";
        ctx.beginPath();
        ctx.moveTo(lx, ly - s * 0.95);
        ctx.lineTo(lx - s * 0.9, ly + s * 0.55);
        ctx.lineTo(lx + s * 0.9, ly + s * 0.55);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === "fortress_wall") {
        const w = Math.max(5, (lm.width ?? 24) * scale);
        const h = Math.max(5, (lm.depth ?? 5) * scale);
        ctx.fillStyle = isDark ? "#232533" : "#4E4842";
        ctx.strokeStyle = "#F0C86E";
        ctx.lineWidth = 1.2;
        ctx.fillRect(lx - w * 0.5, ly - h * 0.5, w, h);
        ctx.strokeRect(lx - w * 0.5, ly - h * 0.5, w, h);
      } else if (lm.kind === "watchtower") {
        ctx.fillStyle = "#A84A2C";
        ctx.strokeStyle = "#FFE49C";
        ctx.lineWidth = 1.4;
        ctx.fillRect(lx - 5.5, ly - 5.5, 11, 11);
        ctx.strokeRect(lx - 5.5, ly - 5.5, 11, 11);
      } else if (lm.kind === "corridor") {
        const w = Math.max(4, (lm.width ?? 6) * scale);
        const h = Math.max(4, (lm.depth ?? 18) * scale);
        ctx.fillStyle = "#9C693D";
        ctx.strokeStyle = "#F0D28A";
        ctx.lineWidth = 1;
        ctx.fillRect(lx - w * 0.5, ly - h * 0.5, w, h);
        ctx.strokeRect(lx - w * 0.5, ly - h * 0.5, w, h);
      } else if (lm.kind === "ruin") {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = isDark ? "#4C445C" : "#5F5950";
        ctx.strokeStyle = isDark ? "#BBA6E8" : "#CFC5B2";
        ctx.lineWidth = 1;
        ctx.fillRect(-4.2, -4.2, 8.4, 8.4);
        ctx.strokeRect(-4.2, -4.2, 8.4, 8.4);
        ctx.restore();
      } else if (lm.kind === "palace") {
        ctx.fillStyle = "#C85A34";
        ctx.strokeStyle = "#F5D98E";
        ctx.lineWidth = 1.4;
        ctx.fillRect(lx - 7, ly - 5, 14, 10);
        ctx.strokeRect(lx - 7, ly - 5, 14, 10);
      } else if (lm.kind === "pagoda") {
        ctx.fillStyle = "#D49B34";
        ctx.strokeStyle = "#FFF4D4";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 7);
        ctx.lineTo(lx - 5.5, ly + 5);
        ctx.lineTo(lx + 5.5, ly + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (lm.kind === "lighthouse") {
        ctx.fillStyle = "#FFE066";
        ctx.strokeStyle = "#8C4A1E";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(lx, ly, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#3B2210";
        ctx.font = `700 9px "Noto Serif SC", serif`;
        ctx.fillText("灯", lx, ly + 0.5);
      } else {
        ctx.fillStyle = "#5A8E88";
        ctx.fillRect(lx - 3.5, ly - 3.5, 7, 7);
      }
    }

    // 6. Breakables (tiny gold specks in combat)
    if (!md.isTown) {
      ctx.fillStyle = "rgba(220, 180, 92, 0.72)";
      for (const b of md.breakables) {
        if (b.broken) continue;
        ctx.beginPath();
        ctx.arc(cx + b.x * scale, cy + b.z * scale, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7. Special zones & shrines
    for (const z of c.zones) {
      const zx = cx + z.x * scale;
      const zy = cy + z.z * scale;
      ctx.strokeStyle = z.color || "#2B7A78";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(zx, zy, z.kind === "encounter_shrine" ? 7.5 : 5.5, 0, Math.PI * 2);
      ctx.stroke();
      if (z.kind === "encounter_shrine") {
        ctx.fillStyle = "#E8BE48";
        ctx.fill();
      }
    }

    // 8. Secret Caves (prominent glowing arch emblem + translucent pill-backed name!)
    for (const cave of md.caves) {
      const cvx = cx + cave.x * scale;
      const cvy = cy + cave.z * scale;
      ctx.fillStyle = cave.explored ? "#5A6B6A" : cave.color;
      ctx.strokeStyle = "#FFF8E4";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cvx, cvy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#182022";
      ctx.font = `700 10px "Noto Serif SC", serif`;
      ctx.fillText(cave.explored ? "✓" : "洞", cvx, cvy + 0.5);
      ctx.font = `700 10.5px "Noto Serif SC", serif`;
      const ctw = ctx.measureText(cave.name).width + 8;
      const cly = cvy - 18;
      ctx.fillStyle = isDark ? "rgba(14, 18, 28, 0.78)" : "rgba(246, 240, 224, 0.86)";
      ctx.fillRect(cvx - ctw * 0.5, cly - 7.5, ctw, 15);
      ctx.fillStyle = isDark ? "#FFF2C8" : "#1C2420";
      ctx.fillText(cave.name, cvx, cly + 0.5);
    }

    // 9. Chests & Boss Altar Bell
    if (!md.isTown) {
      for (const ch of md.chests) {
        const x = cx + ch.x * scale;
        const y = cy + ch.z * scale;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = ch.opened ? "#6A655E" : ch.color;
        ctx.fillRect(-5.2, -5.2, 10.4, 10.4);
        ctx.strokeStyle = ch.opened ? "#A8A29A" : "#FFF8E4";
        ctx.lineWidth = 1.3;
        ctx.strokeRect(-5.2, -5.2, 10.4, 10.4);
        ctx.restore();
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

    // 10. Named Region Calligraphy Labels (spaced cleanly above/below landmarks with pill shadow)
    ctx.font = `700 11.5px "Noto Serif SC", "Songti SC", serif`;
    for (const r of md.regions) {
      const rx = cx + r.x * scale;
      const yOff =
        r.id === "reg_forward"
          ? -20
          : r.id === "reg_entry" || r.id === "tw_plaza"
            ? 24
            : r.id === "reg_nw_cave" || r.id === "tw_cave"
              ? 28
              : 22;
      const ry = cy + r.z * scale + yOff;
      const label = r.name.replace("云深仙镇 · ", "");
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = isDark ? "rgba(14, 18, 28, 0.72)" : "rgba(246, 240, 224, 0.80)";
      ctx.fillRect(rx - tw * 0.5, ry - 8, tw, 16);
      ctx.fillStyle = isDark ? "#FFE8A8" : "#221D16";
      ctx.fillText(label, rx, ry + 0.5);
    }

    // 11. Town portal & NPCs
    if (md.isTown) {
      if (md.portal) {
        const px = cx + md.portal.x * scale;
        const py = cy + md.portal.z * scale;
        ctx.fillStyle = "rgba(61, 200, 184, 0.88)";
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#F5D98E";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      for (const npc of md.npcs) {
        const nx = cx + npc.x * scale;
        const ny = cy + npc.z * scale;
        ctx.fillStyle = npc.color;
        ctx.beginPath();
        ctx.arc(nx, ny, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FFF8E6";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#FFFDF6";
        ctx.font = `700 9px "Noto Serif SC", serif`;
        ctx.fillText(npc.name.slice(0, 1), nx, ny + 0.5);
        if (npc.badge) {
          ctx.fillStyle = npc.badge === "?" ? "#D9A82C" : "#D94B2B";
          ctx.beginPath();
          ctx.arc(nx + 7, ny - 7, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = npc.badge === "?" ? "#1E1912" : "#FFF8E6";
          ctx.font = `700 9px sans-serif`;
          ctx.fillText(npc.badge, nx + 7, ny - 6.5);
        }
      }
    }

    // 12. Active boss
    if (c.boss) {
      const bx = cx + c.boss.x * scale;
      const by = cy + c.boss.z * scale;
      ctx.fillStyle = "#C83B2B";
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F5D98E";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#FFF0C8";
      ctx.font = `700 12px "Noto Serif SC", serif`;
      ctx.fillText(c.boss.name, bx, by - 16);
    }

    // 13. Player arrow
    const px = cx + c.playerX * scale;
    const py = cy + c.playerZ * scale;
    const ang = Math.atan2(c.facingZ, c.facingX);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, -6.5);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(-7, 6.5);
    ctx.closePath();
    ctx.fillStyle = "#3BF0E0";
    ctx.fill();
    ctx.strokeStyle = "#182426";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
