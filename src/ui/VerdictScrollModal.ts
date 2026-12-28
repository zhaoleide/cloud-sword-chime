import type { HudSnapshot } from "../types";
import { formatDamageNum, renderDamageBreakdownHtml } from "./skillIcons";

export class VerdictScrollModal {
  readonly root: HTMLDivElement;
  private onRetry: () => void;
  private onMenu: () => void;
  private lastId = "";

  constructor(onRetry: () => void, onMenu: () => void) {
    this.onRetry = onRetry;
    this.onMenu = onMenu;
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

    const breakdownHtml =
      v.skillStats && v.skillStats.length > 0
        ? `
          <div class="verdict-breakdown">
            <div class="verdict-breakdown-title">神通战绩榜</div>
            ${renderDamageBreakdownHtml(v.skillStats, 6)}
          </div>
        `
        : "";

    this.root.innerHTML = `
      <div class="verdict-scroll">
        <div class="verdict-stamp">${isWin ? "飞升" : "归山"}</div>
        <div class="verdict-outcome" style="color:${isWin ? "#1d5755" : "#6b2e26"}">
          ${isWin ? "万剑朝宗 · 飞升成道" : "道心微损 · 暂归云山"}
        </div>
        <div class="verdict-poem">
          ${v.poem.map((line) => `<div>${line}</div>`).join("")}
        </div>
        <div class="verdict-stats verdict-stats-6">
          <div>境界<span class="verdict-stat-val">${v.realmName}</span></div>
          <div>斩妖<span class="verdict-stat-val">${v.kills}</span></div>
          <div>时长<span class="verdict-stat-val">${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}</span></div>
          <div>总伤 / 秒伤<span class="verdict-stat-val">${m ? `${formatDamageNum(m.totalDamage)} <em>(${formatDamageNum(m.dps)}/s)</em>` : "—"}</span></div>
          <div>拔剑 / 满蓄<span class="verdict-stat-val">${m ? `${m.cleaveCount} / ${m.fullCleaveCount}` : "—"}</span></div>
          <div>承伤 / 破招<span class="verdict-stat-val">${m ? `${Math.round(m.damageTaken)} / ${m.counterHits}` : "—"}</span></div>
        </div>
        ${breakdownHtml}
        <div style="font-size:13px;color:#7c5c0d;letter-spacing:0.08em">
          此行凝得剑魄 <strong>+${v.soulsEarned}</strong>（${v.stageName ?? "终南古观"}${v.calamityLevel ? ` · 第${v.calamityLevel}劫` : ""} · ${v.mainArtName ?? "太白飞剑"} · ${v.rootName}）
        </div>
        <div style="display:flex;gap:14px;justify-content:center;margin-top:4px">
          <button class="primary-ink-btn" data-retry>再入轮回</button>
          <button class="pace-btn" style="padding:12px 22px;font-size:15px" data-menu>返回洞府</button>
        </div>
      </div>
    `;

    this.root.querySelector("[data-retry]")?.addEventListener("click", () => this.onRetry());
    this.root.querySelector("[data-menu]")?.addEventListener("click", () => this.onMenu());
  }
}
