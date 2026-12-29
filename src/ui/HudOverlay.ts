import { ARTS_DATA } from "../data/artsData";
import { getArenaRadiusAtAngle } from "../data/stagesData";
import type { HudSnapshot } from "../types";
import { renderSkillIcon } from "./skillIcons";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export class HudOverlay {
  readonly root: HTMLDivElement;
  private onToggleMute: () => void;
  private onTogglePause: () => void;
  private onCastTreasure?: (idx: 0 | 1) => void;
  private onSummonBoss?: () => void;
  private onExtract?: () => void;

  private readonly xpFill: HTMLDivElement;
  private readonly hpFill: HTMLDivElement;
  private readonly hpText: HTMLDivElement;
  private readonly realmEl: HTMLDivElement;
  private readonly subMetaEl: HTMLDivElement;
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
  private lastDockSig = "";
  private lastTreasureSig = "";
  private currentMode: HudSnapshot["mode"] = "menu";

  constructor(
    onToggleMute: () => void,
    onTogglePause: () => void,
    handlers?: {
      onCastTreasure?: (idx: 0 | 1) => void;
      onSummonBoss?: () => void;
      onExtract?: () => void;
    }
  ) {
    this.onToggleMute = onToggleMute;
    this.onTogglePause = onTogglePause;
    this.onCastTreasure = handlers?.onCastTreasure;
    this.onSummonBoss = handlers?.onSummonBoss;
    this.onExtract = handlers?.onExtract;

    this.root = document.createElement("div");
    this.root.style.display = "none";

    this.root.innerHTML = `
      <div class="xp-hairline"><div class="xp-hairline-fill" data-xp></div></div>
      <div class="hud-top-left">
        <div class="seal-hp">
          <div class="seal-hp-fill" data-hp-fill></div>
          <div class="seal-hp-label">道心</div>
          <div class="seal-hp-text" data-hp-text>120</div>
        </div>
        <div class="hud-realm-block">
          <div class="hud-realm-name" data-realm>凡胎境 Lv.1</div>
          <div class="hud-sub-meta" data-submeta>素衣剑客 · 剑意 0%</div>
        </div>
      </div>

      <div class="boss-hud" data-boss-hud style="display:none">
        <div class="boss-name" data-boss-name></div>
        <div class="boss-bar-track"><div class="boss-bar-fill" data-boss-fill></div></div>
      </div>

      <div class="hud-top-right">
        <button class="hud-action-pill is-boss pointer-on" data-hud-summon-boss style="display:none" title="敲响讨伐钟直接迎战章节首领 (B)">敲钟讨伐 (B)</button>
        <button class="hud-action-pill is-extract pointer-on" data-hud-extract style="display:none" title="满载归山并保留全部收获 (G)">满载归山 (G)</button>
        <div class="hud-pill" data-kills>斩妖 0</div>
        <div class="hud-pill" data-timer>讨伐 0%</div>
        <button class="seal-btn pointer-on" data-mute title="静音 (M)">音</button>
        <button class="seal-btn pointer-on" data-pause title="暂停/难度调节 (P)">歇</button>
      </div>

      <div class="ink-compass-wrap" data-compass-wrap>
        <canvas class="ink-compass-canvas" data-compass width="208" height="208"></canvas>
        <div class="ink-compass-tag" data-compass-tag>终南古观</div>
      </div>

      <div class="notice-toast" data-notice style="display:none"></div>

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
    `;

    this.xpFill = this.root.querySelector("[data-xp]")!;
    this.hpFill = this.root.querySelector("[data-hp-fill]")!;
    this.hpText = this.root.querySelector("[data-hp-text]")!;
    this.realmEl = this.root.querySelector("[data-realm]")!;
    this.subMetaEl = this.root.querySelector("[data-submeta]")!;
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

    this.muteBtn.addEventListener("click", () => this.onToggleMute());
    this.pauseBtn.addEventListener("click", () => this.onTogglePause());
    this.summonBtn.addEventListener("click", () => this.onSummonBoss?.());
    this.extractBtn.addEventListener("click", () => this.onExtract?.());
    this.skillDock.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-cast-treasure]")) return;
      if (this.currentMode === "playing") {
        this.onTogglePause();
      }
    });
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
    const visible =
      snap.mode === "playing" ||
      snap.mode === "levelup" ||
      snap.mode === "encounter" ||
      snap.mode === "paused";
    this.root.style.display = visible ? "block" : "none";
    if (!visible) return;

    this.xpFill.style.width = `${(snap.xpRatio * 100).toFixed(1)}%`;
    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    this.hpFill.style.height = `${hpPct.toFixed(1)}%`;
    this.hpText.textContent = `${Math.ceil(snap.hp)}`;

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

    this.muteBtn.textContent = snap.muted ? "静" : "音";
    this.pauseBtn.textContent = snap.mode === "paused" ? "续" : "歇";

    if (bossActive) {
      this.bossHud.style.display = "block";
      this.bossName.textContent = `${snap.tribulation.bossName}${snap.tribulation.bossPhase > 1 ? ` · 第${snap.tribulation.bossPhase}劫` : ""}`;
      this.bossFill.style.width = `${((snap.tribulation.bossHp / Math.max(1, snap.tribulation.bossMaxHp)) * 100).toFixed(1)}%`;
    } else {
      this.bossHud.style.display = "none";
    }

    const hideRedundantBossNotice =
      bossActive && snap.noticeText === snap.tribulation.title;
    if (snap.noticeTimer > 0 && snap.noticeText && !hideRedundantBossNotice) {
      this.noticeEl.style.display = "block";
      this.noticeEl.textContent = snap.noticeText;
      this.noticeEl.style.opacity = `${Math.min(1, snap.noticeTimer * 1.4).toFixed(2)}`;
    } else {
      this.noticeEl.style.display = "none";
    }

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
          this.onCastTreasure?.(idx);
        });
      });
    }

    if (snap.mode === "paused") {
      this.stateHint.textContent = "已入禅歇 · 可实时调节难度 · 按 P 继续";
    } else if (snap.swordIntent >= 0.99) {
      this.stateHint.textContent = "剑意圆满 · 动身或 Space 拔剑 · E/Q 祭宝";
    } else if (snap.runKind === "secret_realm") {
      this.stateHint.textContent = "秘境刷宝中 · E/Q 祭宝 · G 满载归山";
    } else {
      this.stateHint.textContent = "WASD 行云 · 停步 止水 · Space 拔剑 · E/Q 祭宝";
    }

    this.drawCompass(snap.compass);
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

  private drawCompass(c: HudSnapshot["compass"]): void {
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
    ctx.fillStyle = isDark ? "rgba(18, 22, 30, 0.80)" : "rgba(239, 232, 214, 0.84)";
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
    ctx.fillStyle =
      c.world === "divine"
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

    ctx.strokeStyle = isDark ? "rgba(220, 188, 114, 0.20)" : "rgba(86, 80, 68, 0.18)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - mapR * 0.9, cy);
    ctx.lineTo(cx + mapR * 0.9, cy);
    ctx.moveTo(cx, cy - mapR * 0.9);
    ctx.lineTo(cx, cy + mapR * 0.9);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, mapR * 0.35, 0, Math.PI * 2);
    ctx.strokeStyle = isDark ? "rgba(220, 188, 114, 0.24)" : "rgba(43, 122, 120, 0.24)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.font = "600 13px Songti SC, Noto Serif SC, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isDark ? "rgba(235, 212, 152, 0.78)" : "rgba(62, 54, 44, 0.68)";
    ctx.fillText("北", cx, cy - 84);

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
        ctx.arc(mx, my, 4.4, 0, Math.PI * 2);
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

    const pDist = Math.hypot(c.playerX, c.playerZ);
    const zoneLabel = pDist < 36 ? "内坛" : pDist < 86 ? "中环" : "外域";
    const extra = c.boss ? ` · 妖王` : hasShrine ? ` · 奇遇` : "";
    this.compassTag.textContent = `${c.stageName} · ${zoneLabel}${extra}`;
  }
}
