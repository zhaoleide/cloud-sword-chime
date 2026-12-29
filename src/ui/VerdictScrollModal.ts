import type { HudSnapshot } from "../types";
import { formatDamageNum, renderDamageBreakdownHtml } from "./skillIcons";

export class VerdictScrollModal {
  readonly root: HTMLDivElement;
  private onRetry: () => void;
  private onMenu: () => void;
  private onNextChapter?: () => void;
  private lastId = "";

  constructor(onRetry: () => void, onMenu: () => void, onNextChapter?: () => void) {
    this.onRetry = onRetry;
    this.onMenu = onMenu;
    this.onNextChapter = onNextChapter;
    this.root = document.createElement("div");
    this.root.className = "overlay-backdrop pointer-on";
    this.root.style.display = "none";
  }

  render(snap: HudSnapshot): void {
    const show = (snap.mode === "victory" || snap.mode === "defeat") && Boolean(snap.latestVerdict);
    this.root.style.display = show ? "flex" : "none";
    this.root.classList.toggle("verdict-dawn", snap.mode === "victory");
    if (!show || !snap.latestVerdict) {
      this.lastId = "";
      return;
    }

    const v = snap.latestVerdict;
    if (v.id === this.lastId) return;
    this.lastId = v.id;

    const mins = Math.floor(v.elapsed / 60);
    const secs = Math.floor(v.elapsed % 60);
    const isWin = v.outcome === "victory";
    const m = v.metrics;

    const stamp = v.ascendedRealmName
      ? "破境"
      : v.runKind === "secret_realm"
        ? "满载"
        : isWin
          ? "告捷"
          : "归山";
    const headline = v.ascendedRealmName
      ? `破境飞升 · 晋升「${v.ascendedRealmName}」`
      : v.runKind === "secret_realm"
        ? `秘境满载归山 · 第 ${v.secretWave ?? 1} 波`
        : isWin
          ? `主线告捷 · ${v.stageName}`
          : "道心微损 · 收获已全数保留";

    const bannerHtml = v.firstClearRewardText
      ? `<div class="verdict-first-clear">首通赐宝：${v.firstClearRewardText}</div>`
      : v.ascendedRealmName
        ? `<div class="verdict-first-clear">天道赐福：悟道点 +2 · 等级上限提升 · 仙姿进化！</div>`
        : "";

    const highlightsHtml =
      v.lootHighlights && v.lootHighlights.length > 0
        ? `<div class="verdict-loot-row">${v.lootHighlights
            .slice(0, 8)
            .map((h) => `<span class="verdict-loot-chip" style="border-color:${h.color};color:${h.color}">${h.label}</span>`)
            .join("")}</div>`
        : "";

    const breakdownHtml =
      v.skillStats && v.skillStats.length > 0
        ? `
          <div class="verdict-breakdown">
            <div class="verdict-breakdown-title">神通战绩榜</div>
            ${renderDamageBreakdownHtml(v.skillStats, 6)}
          </div>
        `
        : "";

    const nextBtnHtml =
      isWin && v.runKind === "campaign" && v.nextStageId
        ? `<button class="primary-ink-btn" data-next-chapter>进军下一章</button>`
        : "";

    this.root.innerHTML = `
      <div class="verdict-scroll">
        <div class="verdict-stamp">${stamp}</div>
        <div class="verdict-outcome" style="color:${isWin ? "#1d5755" : "#6b2e26"}">${headline}</div>
        ${bannerHtml}
        <div class="verdict-poem">
          ${v.poem.map((line) => `<div>${line}</div>`).join("")}
        </div>
        <div class="verdict-stats verdict-stats-6">
          <div>境界<span class="verdict-stat-val">${v.realmName}</span></div>
          <div>斩妖<span class="verdict-stat-val">${v.kills}</span></div>
          <div>时长<span class="verdict-stat-val">${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}</span></div>
          <div>等级精进<span class="verdict-stat-val">+${v.levelsGained ?? 0} 级</span></div>
          <div>总伤 / 秒伤<span class="verdict-stat-val">${m ? `${formatDamageNum(m.totalDamage)} <em>(${formatDamageNum(m.dps)}/s)</em>` : "—"}</span></div>
          <div>承伤 / 破招<span class="verdict-stat-val">${m ? `${Math.round(m.damageTaken)} / ${m.counterHits}` : "—"}</span></div>
        </div>
        ${highlightsHtml}
        ${breakdownHtml}
        <div style="font-size:13px;color:#7c5c0d;letter-spacing:0.06em">
          此行凝得灵石 <strong>+${v.soulsEarned}</strong>（所有装备、秘籍、法宝与修为均已永久保存）
        </div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:4px">
          ${nextBtnHtml}
          <button class="${nextBtnHtml ? "pace-btn verdict-sec-btn" : "primary-ink-btn"}" data-retry>再次历练</button>
          <button class="pace-btn verdict-sec-btn" data-menu>返回洞府整备</button>
        </div>
      </div>
    `;

    this.root.querySelector("[data-next-chapter]")?.addEventListener("click", () => this.onNextChapter?.());
    this.root.querySelector("[data-retry]")?.addEventListener("click", () => this.onRetry());
    this.root.querySelector("[data-menu]")?.addEventListener("click", () => this.onMenu());
  }
}
