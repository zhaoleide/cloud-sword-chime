import type { HudSnapshot } from "../types";
import { formatDamageNum, renderDamageBreakdownHtml, renderSkillIcon } from "./skillIcons";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export class PauseScrollModal {
  readonly root: HTMLDivElement;
  private onResume: () => void;
  private onToggleMute: () => void;
  private onRetry: () => void;
  private onMenu: () => void;
  private lastSig = "";

  constructor(handlers: {
    onResume: () => void;
    onToggleMute: () => void;
    onRetry: () => void;
    onMenu: () => void;
  }) {
    this.onResume = handlers.onResume;
    this.onToggleMute = handlers.onToggleMute;
    this.onRetry = handlers.onRetry;
    this.onMenu = handlers.onMenu;
    this.root = document.createElement("div");
    this.root.className = "overlay-backdrop pointer-on";
    this.root.style.display = "none";
  }

  render(snap: HudSnapshot): void {
    const show = snap.mode === "paused";
    this.root.style.display = show ? "flex" : "none";
    if (!show) {
      this.lastSig = "";
      return;
    }

    const sig = [
      Math.floor(snap.wallElapsed),
      Math.ceil(snap.hp),
      snap.muted ? 1 : 0,
      snap.kills,
      Math.round(snap.metrics.totalDamage),
      snap.cultivationRank,
      snap.formTier,
      snap.revivesLeft,
      snap.mainArt.id,
      snap.mainArt.level,
      snap.subArts.map((a) => `${a.id}:${a.level}`).join(","),
      snap.passives.map((a) => `${a.id}:${a.level}`).join(","),
      snap.fusions.map((f) => f.id).join(","),
    ].join("|");
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    const renderSlotItem = (
      item: HudSnapshot["mainArt"] | null,
      slotTag: string
    ) => {
      if (!item) {
        return `
          <div class="pause-slot-row is-empty">
            <div class="pause-slot-placeholder">${slotTag}</div>
            <div class="pause-slot-info">
              <div class="pause-slot-name">虚位以待（空${slotTag}槽）</div>
              <div class="pause-slot-desc">升级顿悟时可新悟一门${slotTag === "辅" ? "辅修神通" : "心法秘术"}</div>
            </div>
          </div>
        `;
      }
      const isMax = item.level >= item.maxLevel;
      return `
        <div class="pause-slot-row${isMax ? " is-max" : ""}" style="--scol:${item.color}">
          ${renderSkillIcon(item.id, { size: 32, color: item.color, golden: isMax })}
          <div class="pause-slot-info">
            <div class="pause-slot-head">
              <span class="pause-slot-name">${item.name}</span>
              <span class="pause-slot-lv">${slotTag} · ${isMax ? "圆满" : `Lv.${item.level}/${item.maxLevel}`}</span>
            </div>
            <div class="pause-slot-desc">${item.levelNote || item.summary}</div>
          </div>
        </div>
      `;
    };

    const subSlotsHtml = [0, 1, 2]
      .map((i) => renderSlotItem(snap.subArts[i] ?? null, "辅"))
      .join("");
    const passiveSlotsHtml = [0, 1, 2]
      .map((i) => renderSlotItem(snap.passives[i] ?? null, "心"))
      .join("");

    const fusionsHtml =
      snap.fusions.length > 0
        ? `
          <div class="pause-fusions-block">
            <div class="pause-sub-label">已证合道演化</div>
            ${snap.fusions
              .map(
                (f) => `
                  <div class="pause-slot-row is-fusion" style="--scol:${f.color}">
                    ${renderSkillIcon(f.id, { size: 30, color: f.color, golden: true })}
                    <div class="pause-slot-info">
                      <div class="pause-slot-head">
                        <span class="pause-slot-name">《${f.name}》</span>
                        <span class="pause-slot-lv is-gold">合道</span>
                      </div>
                      <div class="pause-slot-desc">${f.description}</div>
                    </div>
                  </div>
                `
              )
              .join("")}
          </div>
        `
        : "";

    const m = snap.metrics;
    this.root.innerHTML = `
      <div class="pause-scroll">
        <div class="pause-header">
          <div>
            <div class="pause-title">禅歇观心 · 道途总览</div>
            <div class="pause-meta-strip">
              <span>${snap.stageName}</span>
              <span>·</span>
              <span>${snap.subRealmName}</span>
              ${snap.calamityLevel > 0 ? `<span>·</span><span>第${snap.calamityLevel}劫</span>` : ""}
              <span>·</span>
              <span>${snap.cultivationTitle}${snap.cultivationRank > 0 ? `(${snap.cultivationRank})` : ""}</span>
              <span>·</span>
              <span>仙姿：${snap.formName}</span>
              ${snap.revivesLeft > 0 ? `<span>·</span><span>涅槃×${snap.revivesLeft}</span>` : ""}
              <span>·</span>
              <span>${formatTime(snap.wallElapsed)}</span>
              <span>·</span>
              <span>道心 ${Math.ceil(snap.hp)}/${Math.round(snap.maxHp)}</span>
              <span>·</span>
              <span>剑意 ${Math.round(snap.swordIntent * 100)}%</span>
            </div>
          </div>
          <div class="pause-stamp">禅歇</div>
        </div>

        <div class="pause-grid">
          <div class="pause-col">
            <div class="pause-sub-label">当前神通槽位（1主 · 3辅 · 3心）</div>
            <div class="pause-slots-list">
              ${renderSlotItem(snap.mainArt, "主")}
              ${subSlotsHtml}
              ${passiveSlotsHtml}
            </div>
            ${fusionsHtml}
          </div>

          <div class="pause-col">
            <div class="pause-sub-label">实时神通战绩</div>
            <div class="pause-metrics-grid">
              <div>总伤<span>${formatDamageNum(m.totalDamage)}</span></div>
              <div>秒伤<span>${formatDamageNum(m.dps)}</span></div>
              <div>拔剑/满蓄<span>${m.cleaveCount} / ${m.fullCleaveCount}</span></div>
              <div>破招<span>${m.counterHits}</span></div>
              <div>承伤<span>${Math.round(m.damageTaken)}</span></div>
            </div>
            ${renderDamageBreakdownHtml(snap.skillStats, 7)}
          </div>
        </div>

        <div class="pause-actions">
          <button class="primary-ink-btn" data-pause-resume>继续修行</button>
          <button class="pace-btn pause-sec-btn" data-pause-mute>${snap.muted ? "开启雅乐" : "静心静音"}</button>
          <button class="pace-btn pause-sec-btn" data-pause-retry>重入此境</button>
          <button class="pace-btn pause-sec-btn" data-pause-menu>归山返洞府</button>
        </div>
      </div>
    `;

    this.root.querySelector("[data-pause-resume]")?.addEventListener("click", () => this.onResume());
    this.root.querySelector("[data-pause-mute]")?.addEventListener("click", () => this.onToggleMute());
    this.root.querySelector("[data-pause-retry]")?.addEventListener("click", () => this.onRetry());
    this.root.querySelector("[data-pause-menu]")?.addEventListener("click", () => this.onMenu());
  }
}
