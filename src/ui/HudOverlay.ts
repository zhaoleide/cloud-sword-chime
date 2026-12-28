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

  private readonly xpFill: HTMLDivElement;
  private readonly hpFill: HTMLDivElement;
  private readonly hpText: HTMLDivElement;
  private readonly realmEl: HTMLDivElement;
  private readonly subMetaEl: HTMLDivElement;
  private readonly timerEl: HTMLDivElement;
  private readonly killEl: HTMLDivElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly bossHud: HTMLDivElement;
  private readonly bossName: HTMLDivElement;
  private readonly bossFill: HTMLDivElement;
  private readonly noticeEl: HTMLDivElement;
  private readonly skillDock: HTMLDivElement;
  private readonly artsRow: HTMLDivElement;
  private readonly fusionsRow: HTMLDivElement;
  private readonly stateHint: HTMLDivElement;
  private readonly compassWrap: HTMLDivElement;
  private readonly compassCanvas: HTMLCanvasElement;
  private readonly compassCtx: CanvasRenderingContext2D;
  private readonly compassTag: HTMLDivElement;
  private lastDockSig = "";
  private currentMode: HudSnapshot["mode"] = "menu";

  constructor(onToggleMute: () => void, onTogglePause: () => void) {
    this.onToggleMute = onToggleMute;
    this.onTogglePause = onTogglePause;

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
          <div class="hud-realm-name" data-realm>炼气初阶</div>
          <div class="hud-sub-meta" data-submeta>Lv.1 · 剑意 0%</div>
        </div>
      </div>

      <div class="boss-hud" data-boss-hud style="display:none">
        <div class="boss-name" data-boss-name></div>
        <div class="boss-bar-track"><div class="boss-bar-fill" data-boss-fill></div></div>
      </div>

      <div class="hud-top-right">
        <div class="hud-pill" data-kills>斩妖 0</div>
        <div class="hud-pill" data-timer>00:00 / 15:00</div>
        <button class="seal-btn pointer-on" data-mute title="静音 (M)">音</button>
        <button class="seal-btn pointer-on" data-pause title="暂停 (P)">歇</button>
      </div>

      <div class="ink-compass-wrap" data-compass-wrap>
        <canvas class="ink-compass-canvas" data-compass width="208" height="208"></canvas>
        <div class="ink-compass-tag" data-compass-tag>太极主坛</div>
      </div>

      <div class="notice-toast" data-notice style="display:none"></div>

      <div class="hud-bottom-left hud-skill-dock pointer-on" data-skill-dock title="点击查看道途详情与实时战绩 (P)">
        <div class="arts-row dock-fusions" data-fusions></div>
        <div class="dock-slots" data-arts></div>
      </div>

      <div class="hud-bottom-right" data-hint>
        WASD/左键 行云 · 停步 止水入定 · Space 御风拔剑
      </div>
    `;

    this.xpFill = this.root.querySelector("[data-xp]")!;
    this.hpFill = this.root.querySelector("[data-hp-fill]")!;
    this.hpText = this.root.querySelector("[data-hp-text]")!;
    this.realmEl = this.root.querySelector("[data-realm]")!;
    this.subMetaEl = this.root.querySelector("[data-submeta]")!;
    this.timerEl = this.root.querySelector("[data-timer]")!;
    this.killEl = this.root.querySelector("[data-kills]")!;
    this.muteBtn = this.root.querySelector("[data-mute]")!;
    this.pauseBtn = this.root.querySelector("[data-pause]")!;
    this.bossHud = this.root.querySelector("[data-boss-hud]")!;
    this.bossName = this.root.querySelector("[data-boss-name]")!;
    this.bossFill = this.root.querySelector("[data-boss-fill]")!;
    this.noticeEl = this.root.querySelector("[data-notice]")!;
    this.skillDock = this.root.querySelector("[data-skill-dock]")!;
    this.artsRow = this.root.querySelector("[data-arts]")!;
    this.fusionsRow = this.root.querySelector("[data-fusions]")!;
    this.stateHint = this.root.querySelector("[data-hint]")!;
    this.compassWrap = this.root.querySelector("[data-compass-wrap]")!;
    this.compassCanvas = this.root.querySelector("[data-compass]")!;
    this.compassCtx = this.compassCanvas.getContext("2d")!;
    this.compassTag = this.root.querySelector("[data-compass-tag]")!;

    this.muteBtn.addEventListener("click", () => this.onToggleMute());
    this.pauseBtn.addEventListener("click", () => this.onTogglePause());
    this.skillDock.addEventListener("click", () => {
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
        ${renderSkillIcon(item.id, { size: 28, color: item.color, golden: isMax })}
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

    this.realmEl.textContent = `${snap.stageName} · ${snap.subRealmName}${snap.calamityLevel > 0 ? ` · ${snap.calamityLevel}劫` : ""}`;
    const stateLabel =
      snap.playerState === "meditating"
        ? "止水"
        : snap.playerState === "moving"
          ? "行云"
          : snap.playerState === "dashing"
            ? "御风"
            : "凝神";
    this.subMetaEl.textContent = `境 ${snap.level} · ${snap.formName} · ${stateLabel} · 剑意 ${Math.round(snap.swordIntent * 100)}%${snap.revivesLeft > 0 ? ` · 涅槃×${snap.revivesLeft}` : ""}`;
    this.killEl.textContent = `斩妖 ${snap.kills}`;
    this.timerEl.textContent = `${formatTime(snap.elapsed)} / ${formatTime(snap.targetDuration)}`;
    this.muteBtn.textContent = snap.muted ? "静" : "音";
    this.pauseBtn.textContent = snap.mode === "paused" ? "续" : "歇";

    if (snap.tribulation.active && snap.tribulation.bossKind !== "none") {
      this.bossHud.style.display = "block";
      this.bossName.textContent = `${snap.tribulation.bossName}${snap.tribulation.bossPhase > 1 ? ` · 第${snap.tribulation.bossPhase}劫` : ""}`;
      this.bossFill.style.width = `${((snap.tribulation.bossHp / Math.max(1, snap.tribulation.bossMaxHp)) * 100).toFixed(1)}%`;
    } else {
      this.bossHud.style.display = "none";
    }

    const hideRedundantBossNotice =
      snap.tribulation.active &&
      snap.tribulation.bossKind !== "none" &&
      snap.noticeText === snap.tribulation.title;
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
            `<div class="fusion-badge" style="border-color:${f.color}" title="${f.description.replace(/"/g, "&quot;")}">${renderSkillIcon(f.id, { size: 18, color: f.color, golden: true })}<span>合道 · 《${f.name}》</span></div>`
        )
        .join("");

      const subSlots = [0, 1, 2].map((i) => this.renderDockSlot(snap.subArts[i] ?? null, "sub")).join("");
      const passiveSlots = [0, 1, 2].map((i) => this.renderDockSlot(snap.passives[i] ?? null, "passive")).join("");
      this.artsRow.innerHTML = `
        ${this.renderDockSlot(snap.mainArt, "main")}
        <span class="dock-sep"></span>
        ${subSlots}
        <span class="dock-sep"></span>
        ${passiveSlots}
      `;
    }

    if (snap.mode === "paused") {
      this.stateHint.textContent = "已入禅歇 · 按 P 或点击「续」继续";
    } else if (snap.swordIntent >= 0.99) {
      this.stateHint.textContent = "剑意圆满 · 动身或按 Space 斩出「万象归宗」";
    } else if (snap.swordIntent >= 0.5) {
      this.stateHint.textContent = "剑意初成 · 动身即可惊鸿拔剑";
    } else {
      this.stateHint.textContent = "WASD/左键 行云 · 停步 止水入定 · Space 御风拔剑";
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
    const size = 208;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const maxR = 92;
    const scale = 86 / Math.max(1, c.arenaRadius);
    const isDark = c.isDarkScene || c.world === "demon" || c.world === "divine";
    this.compassWrap.classList.toggle("is-dark", isDark);
    this.root.classList.toggle("is-dark-hud", isDark);

    const palette =
      c.world === "demon"
        ? { bg0: "rgba(48, 22, 28, 0.90)", bg1: "rgba(24, 12, 16, 0.92)", rimOuter: "rgba(214, 78, 56, 0.72)", rimInner: "rgba(232, 166, 72, 0.45)", spoke: "rgba(235, 198, 178, 0.16)", ring: "rgba(228, 108, 72, 0.44)", text: "rgba(248, 228, 210, 0.9)" }
        : c.world === "immortal"
          ? { bg0: "rgba(238, 249, 248, 0.92)", bg1: "rgba(202, 228, 226, 0.90)", rimOuter: "rgba(48, 128, 122, 0.66)", rimInner: "rgba(208, 168, 72, 0.62)", spoke: "rgba(42, 92, 96, 0.16)", ring: "rgba(56, 148, 140, 0.44)", text: "rgba(32, 74, 78, 0.88)" }
          : c.world === "divine"
            ? { bg0: "rgba(26, 36, 62, 0.90)", bg1: "rgba(14, 20, 38, 0.92)", rimOuter: "rgba(228, 188, 86, 0.78)", rimInner: "rgba(154, 198, 255, 0.44)", spoke: "rgba(230, 212, 152, 0.18)", ring: "rgba(232, 192, 82, 0.42)", text: "rgba(250, 236, 192, 0.92)" }
            : isDark
              ? { bg0: "rgba(44, 52, 61, 0.88)", bg1: "rgba(18, 22, 28, 0.90)", rimOuter: "rgba(197, 155, 39, 0.62)", rimInner: "rgba(235, 222, 192, 0.34)", spoke: "rgba(232, 220, 194, 0.16)", ring: "rgba(118, 198, 194, 0.36)", text: "rgba(240, 232, 212, 0.86)" }
              : { bg0: "rgba(246, 241, 229, 0.92)", bg1: "rgba(213, 203, 181, 0.88)", rimOuter: "rgba(58, 52, 42, 0.62)", rimInner: "rgba(197, 155, 39, 0.56)", spoke: "rgba(58, 52, 42, 0.18)", ring: "rgba(43, 122, 120, 0.42)", text: "rgba(58, 52, 42, 0.82)" };

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR);
    bg.addColorStop(0, palette.bg0);
    bg.addColorStop(1, palette.bg1);
    ctx.fillStyle = bg;
    this.traceRimPath(ctx, cx, cy, c.rimStyle, maxR);
    ctx.fill();

    ctx.save();
    this.traceRimPath(ctx, cx, cy, c.rimStyle, maxR - 2.5);
    ctx.clip();

    ctx.strokeStyle = palette.spoke;
    ctx.lineWidth = 1.3;
    const spokes = c.rimStyle === 3 ? 4 : 8;
    for (let k = 0; k < spokes; k++) {
      const a = k * ((Math.PI * 2) / spokes);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (18 * scale), cy + Math.sin(a) * (18 * scale));
      ctx.lineTo(cx + Math.cos(a) * (126 * scale), cy + Math.sin(a) * (126 * scale));
      ctx.stroke();
    }

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = palette.ring;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 82 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const px = cx + c.playerX * scale;
    const pz = cy + c.playerZ * scale;

    let hasShrine = false;
    const pulse = 0.5 + 0.5 * Math.sin(c.elapsed * 5.2);
    for (const z of c.zones) {
      const zx = cx + z.x * scale;
      const zz = cy + z.z * scale;
      if (z.kind === "encounter_shrine") {
        hasShrine = true;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isDark ? "rgba(232, 192, 82, 0.88)" : "rgba(197, 155, 39, 0.84)";
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(px, pz);
        ctx.lineTo(zx, zz);
        ctx.stroke();
        ctx.restore();

        const rStar = 7.4 + pulse * 1.9;
        ctx.fillStyle = "#edc454";
        ctx.strokeStyle = isDark ? "#fff4cf" : "#6f490c";
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(zx, zz - rStar);
        ctx.lineTo(zx + rStar * 0.8, zz);
        ctx.lineTo(zx, zz + rStar);
        ctx.lineTo(zx - rStar * 0.8, zz);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (z.kind === "sword_stele" || z.kind === "abyss_obelisk" || z.kind === "thunder_pillar") {
        ctx.fillStyle = z.color;
        ctx.fillRect(zx - 3.6, zz - 3.6, 7.2, 7.2);
        ctx.strokeStyle = isDark ? "#1c2228" : "#f6f1e5";
        ctx.lineWidth = 1;
        ctx.strokeRect(zx - 3.6, zz - 3.6, 7.2, 7.2);
      } else {
        ctx.strokeStyle = z.color;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(zx, zz, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (c.boss) {
      const bx = cx + c.boss.x * scale;
      const bz = cy + c.boss.z * scale;
      ctx.strokeStyle = `rgba(220, 74, 54, ${(0.38 + pulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, bz, 8.5 + pulse * 4.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#c43f2d";
      ctx.strokeStyle = "#f8f0e2";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, bz, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const yaw = Math.atan2(c.facingZ, c.facingX);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(yaw);
    ctx.beginPath();
    ctx.moveTo(11.4, 0);
    ctx.lineTo(-7.2, -6.4);
    ctx.lineTo(-3.2, 0);
    ctx.lineTo(-7.2, 6.4);
    ctx.closePath();
    ctx.strokeStyle = "rgba(18, 22, 24, 0.72)";
    ctx.lineWidth = 3.8;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fillStyle = isDark ? "#58cec9" : "#1f7874";
    ctx.strokeStyle = "#faf5eb";
    ctx.lineWidth = 1.8;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    ctx.strokeStyle = palette.rimOuter;
    ctx.lineWidth = 2.6;
    this.traceRimPath(ctx, cx, cy, c.rimStyle, maxR);
    ctx.stroke();

    ctx.strokeStyle = palette.rimInner;
    ctx.lineWidth = 1.4;
    this.traceRimPath(ctx, cx, cy, c.rimStyle, maxR - 4.5);
    ctx.stroke();

    ctx.fillStyle = palette.text;
    ctx.font = '600 14px "Songti SC", "STSong", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("北", cx, cy - maxR + 20);
    ctx.restore();

    const dist = Math.hypot(c.playerX, c.playerZ);
    const zoneLabel = dist < 26 ? "内坛" : dist < 92 ? "中域" : "外崖";
    this.compassTag.textContent = hasShrine ? `${c.stageName} · 奇遇显现` : `${c.stageName} · ${zoneLabel}`;
  }
}
