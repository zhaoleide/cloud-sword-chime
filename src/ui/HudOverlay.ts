import type { HudSnapshot } from "../types";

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
  private readonly artsRow: HTMLDivElement;
  private readonly fusionsRow: HTMLDivElement;
  private readonly stateHint: HTMLDivElement;
  private readonly compassWrap: HTMLDivElement;
  private readonly compassCanvas: HTMLCanvasElement;
  private readonly compassCtx: CanvasRenderingContext2D;
  private readonly compassTag: HTMLDivElement;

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

      <div class="hud-bottom-left">
        <div class="arts-row" data-arts></div>
        <div class="arts-row" data-fusions></div>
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
    this.artsRow = this.root.querySelector("[data-arts]")!;
    this.fusionsRow = this.root.querySelector("[data-fusions]")!;
    this.stateHint = this.root.querySelector("[data-hint]")!;
    this.compassWrap = this.root.querySelector("[data-compass-wrap]")!;
    this.compassCanvas = this.root.querySelector("[data-compass]")!;
    this.compassCtx = this.compassCanvas.getContext("2d")!;
    this.compassTag = this.root.querySelector("[data-compass-tag]")!;

    this.muteBtn.addEventListener("click", () => this.onToggleMute());
    this.pauseBtn.addEventListener("click", () => this.onTogglePause());
  }

  render(snap: HudSnapshot): void {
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
    this.subMetaEl.textContent = `境 ${snap.level} · ${stateLabel} · 剑意 ${Math.round(snap.swordIntent * 100)}%`;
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

    const items = [snap.mainArt, ...snap.subArts, ...snap.passives];
    this.artsRow.innerHTML = items
      .map(
        (it) =>
          `<div class="art-seal"><span class="art-dot" style="background:${it.color}"></span><span>${it.name} ${it.level}/${it.maxLevel}</span></div>`
      )
      .join("");

    this.fusionsRow.innerHTML = snap.fusions
      .map((f) => `<div class="fusion-badge" style="border-color:${f.color}">合道 · 《${f.name}》</div>`)
      .join("");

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

  private drawCompass(c: HudSnapshot["compass"]): void {
    const ctx = this.compassCtx;
    const size = 208;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const maxR = 94;
    const scale = 88 / Math.max(1, c.arenaRadius);
    const isDark = c.realmId === "core" || c.realmId === "nascent";
    this.compassWrap.classList.toggle("is-dark", isDark);

    ctx.clearRect(0, 0, size, size);

    // 1. Song-Yuan parchment disc (adapts to muted slate-parchment in night realms)
    ctx.save();
    const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR);
    if (isDark) {
      bg.addColorStop(0, "rgba(44, 52, 61, 0.88)");
      bg.addColorStop(0.75, "rgba(30, 36, 44, 0.88)");
      bg.addColorStop(1, "rgba(18, 22, 28, 0.90)");
    } else {
      bg.addColorStop(0, "rgba(246, 241, 229, 0.92)");
      bg.addColorStop(0.75, "rgba(235, 228, 211, 0.88)");
      bg.addColorStop(1, "rgba(213, 203, 181, 0.88)");
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.fill();

    // Clip interior markers inside the double rim so extreme boundary positions never spill out
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, maxR - 2.5, 0, Math.PI * 2);
    ctx.clip();

    // 2. Subtle 8-road spokes & concentric zone rings (26u Taiji, 92u Eight Roads)
    ctx.strokeStyle = isDark ? "rgba(232, 220, 194, 0.16)" : "rgba(58, 52, 42, 0.18)";
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (22 * scale), cy + Math.sin(a) * (22 * scale));
      ctx.lineTo(cx + Math.cos(a) * (126 * scale), cy + Math.sin(a) * (126 * scale));
      ctx.stroke();
    }

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = isDark ? "rgba(118, 198, 194, 0.36)" : "rgba(43, 122, 120, 0.42)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 92 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. Player compass coordinates
    const px = cx + c.playerX * scale;
    const pz = cy + c.playerZ * scale;

    // 5. Stage zones & golden encounter shrines (with dashed gold guide line)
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
      } else if (z.kind === "sword_stele") {
        ctx.fillStyle = isDark ? "rgba(218, 146, 86, 0.9)" : "rgba(179, 106, 52, 0.85)";
        ctx.fillRect(zx - 3.6, zz - 3.6, 7.2, 7.2);
        ctx.strokeStyle = isDark ? "#1c2228" : "#f6f1e5";
        ctx.lineWidth = 1;
        ctx.strokeRect(zx - 3.6, zz - 3.6, 7.2, 7.2);
      } else {
        ctx.strokeStyle =
          z.kind === "bamboo_vortex"
            ? isDark ? "#5cc29b" : "#3b8b6c"
            : z.kind === "frost_lotus"
              ? isDark ? "#7bc2ed" : "#4f8cb8"
              : isDark ? "#5ec4bf" : "#2b7a78";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(zx, zz, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 6. Pulsing cinnabar Boss mark
    if (c.boss) {
      const bx = cx + c.boss.x * scale;
      const bz = cy + c.boss.z * scale;
      ctx.strokeStyle = `rgba(210, 74, 54, ${(0.38 + pulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, bz, 8.5 + pulse * 4.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#c43f2d";
      ctx.strokeStyle = isDark ? "#f6efe2" : "#f8f0e2";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, bz, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 7. Player directional jade arrow (crisp dark+ivory outline stays readable even overlapping Boss)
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
    ctx.restore(); // end interior clip

    // 3. Double ink & muted gold rim + 8 cardinal/diagonal ticks
    ctx.strokeStyle = isDark ? "rgba(197, 155, 39, 0.62)" : "rgba(58, 52, 42, 0.62)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isDark ? "rgba(235, 222, 192, 0.34)" : "rgba(197, 155, 39, 0.56)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR - 4.5, 0, Math.PI * 2);
    ctx.stroke();

    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI / 4);
      const isCard = k % 2 === 0;
      const r0 = maxR - (isCard ? 10 : 6);
      ctx.strokeStyle = isDark
        ? isCard ? "rgba(235, 222, 192, 0.66)" : "rgba(235, 222, 192, 0.34)"
        : isCard ? "rgba(58, 52, 42, 0.66)" : "rgba(58, 52, 42, 0.36)";
      ctx.lineWidth = isCard ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      ctx.stroke();
    }

    ctx.fillStyle = isDark ? "rgba(240, 232, 212, 0.86)" : "rgba(58, 52, 42, 0.78)";
    ctx.font = '600 14px "Songti SC", "STSong", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("北", cx, cy - maxR + 18);
    ctx.restore();

    // 8. Zone subtitle tag
    const dist = Math.hypot(c.playerX, c.playerZ);
    const zoneName = dist < 26 ? "太极主坛" : dist < 92 ? "八方古道" : "云崖外环";
    this.compassTag.textContent = hasShrine ? `${zoneName} · 奇遇显现` : zoneName;
  }
}
