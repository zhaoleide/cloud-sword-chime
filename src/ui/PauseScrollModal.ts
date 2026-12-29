import { DIFFICULTIES_DATA, DIFFICULTY_IDS } from "../data/rpgData";
import { CAMERA_PITCH_ORDER, CAMERA_PITCH_PRESETS } from "../data/worldContentData";
import type { CameraPitchMode, DifficultyId, HudSnapshot } from "../types";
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
  private onSetDifficulty?: (diff: DifficultyId) => void;
  private onExtract?: () => void;
  private onSetCameraPitch?: (mode: CameraPitchMode) => void;
  private lastSig = "";

  constructor(handlers: {
    onResume: () => void;
    onToggleMute: () => void;
    onRetry: () => void;
    onMenu: () => void;
    onSetDifficulty?: (diff: DifficultyId) => void;
    onExtract?: () => void;
    onSetCameraPitch?: (mode: CameraPitchMode) => void;
  }) {
    this.onResume = handlers.onResume;
    this.onToggleMute = handlers.onToggleMute;
    this.onRetry = handlers.onRetry;
    this.onMenu = handlers.onMenu;
    this.onSetDifficulty = handlers.onSetDifficulty;
    this.onExtract = handlers.onExtract;
    this.onSetCameraPitch = handlers.onSetCameraPitch;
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
      snap.difficulty,
      snap.cameraPitchMode ?? "scroll",
      Math.round(snap.metrics.totalDamage),
      snap.runLootSummary.equips,
      snap.runLootSummary.stones,
      snap.formTier,
      snap.mainArt.id,
      snap.mainArt.level,
      snap.subArts.map((a) => `${a.id}:${a.level}`).join(","),
      snap.passives.map((a) => `${a.id}:${a.level}`).join(","),
      snap.equippedTreasures.map((t) => t?.id ?? "").join(","),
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
              <div class="pause-slot-desc">回洞府「藏经阁」可装配已学神通</div>
            </div>
          </div>
        `;
      }
      const isMax = item.level >= item.maxLevel;
      return `
        <div class="pause-slot-row${isMax ? " is-max" : ""}" style="--scol:${item.color}">
          ${renderSkillIcon(item.id, { size: 28, color: item.color, golden: isMax })}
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

    const subSlotsHtml = [0, 1, 2, 3].map((i) => renderSlotItem(snap.subArts[i] ?? null, "辅")).join("");
    const passiveSlotsHtml = [0, 1, 2].map((i) => renderSlotItem(snap.passives[i] ?? null, "心")).join("");

    const diffRowHtml = DIFFICULTY_IDS.map((did) => {
      const d = DIFFICULTIES_DATA[did];
      const active = snap.difficulty === did;
      return `<button type="button" class="diff-pill${active ? " active" : ""}" data-pause-diff="${did}" style="--dcol:${d.color}">${d.short}</button>`;
    }).join("");

    const curPitch = snap.cameraPitchMode ?? "scroll";
    const pitchRowHtml = CAMERA_PITCH_ORDER.map((pid) => {
      const p = CAMERA_PITCH_PRESETS[pid];
      const active = curPitch === pid;
      return `<button type="button" class="diff-pill pitch-pill${active ? " active" : ""}" data-pause-pitch="${pid}">${p.short}</button>`;
    }).join("");

    const loot = snap.runLootSummary;
    const lootLine = `装备 ${loot.equips} · 秘籍 ${loot.tomes} · 法宝 ${loot.treasures} · 灵石 +${loot.stones} · 玄铁 +${loot.iron} · 破境丹 +${loot.pills}`;

    const treasuresHtml = snap.equippedTreasures
      .map((t, idx) =>
        t
          ? `<div class="pause-treasure-chip" style="--tcol:${t.color}">${renderSkillIcon(t.id, { size: 24, color: t.color, golden: true })}<span>[${idx === 0 ? "E" : "Q"}] ${t.name} ${t.stars}★</span></div>`
          : `<div class="pause-treasure-chip is-empty">[${idx === 0 ? "E" : "Q"}] 未佩法宝</div>`
      )
      .join("");

    const fusionsHtml =
      snap.fusions.length > 0
        ? `<div class="pause-fusions-block"><div class="pause-sub-label">已激活合道演化</div>${snap.fusions
            .map(
              (f) =>
                `<div class="pause-slot-row is-fusion" style="--scol:${f.color}">${renderSkillIcon(f.id, { size: 26, color: f.color, golden: true })}<div class="pause-slot-info"><div class="pause-slot-head"><span class="pause-slot-name">《${f.name}》</span><span class="pause-slot-lv is-gold">合道</span></div></div></div>`
            )
            .join("")}</div>`
        : "";

    const m = snap.metrics;
    this.root.innerHTML = `
      <div class="pause-scroll">
        <div class="pause-header">
          <div>
            <div class="pause-title">禅歇观心 · 历练总览</div>
            <div class="pause-meta-strip">
              <span>${snap.rpgRealmName} Lv.${snap.level}</span>
              <span>·</span>
              <span>战力 ${formatDamageNum(snap.combatPower)}</span>
              <span>·</span>
              <span>${snap.runKind === "secret_realm" ? `${snap.secretRealmName} 第${snap.secretWave}波` : snap.stageName}</span>
              <span>·</span>
              <span>${formatTime(snap.wallElapsed)}</span>
              <span>·</span>
              <span>道心 ${Math.ceil(snap.hp)}/${Math.round(snap.maxHp)}</span>
            </div>
          </div>
          <div class="pause-stamp">禅歇</div>
        </div>

        <div class="pause-diff-bar">
          <span class="pause-diff-label">实时难度调节</span>
          <div class="diff-pills">${diffRowHtml}</div>
          <span class="pause-diff-hint">${DIFFICULTIES_DATA[snap.difficulty].desc}</span>
        </div>

        <div class="pause-diff-bar pause-pitch-bar">
          <span class="pause-diff-label">镜头俯角 (V)</span>
          <div class="diff-pills">${pitchRowHtml}</div>
          <span class="pause-diff-hint">鼠标滚轮可随时自由缩放远近</span>
        </div>

        <div class="pause-loot-bar">此行已获（全数实时落袋）：${lootLine}</div>

        <div class="pause-grid">
          <div class="pause-col">
            <div class="pause-sub-label">当前神通（1主 · 4辅 · 3心）与法宝</div>
            <div class="pause-treasures-row">${treasuresHtml}</div>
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
          <button class="pace-btn pause-sec-btn is-gold-outline" data-pause-extract>满载归山（保留收获）</button>
          <button class="pace-btn pause-sec-btn" data-pause-mute>${snap.muted ? "开启雅乐" : "静心静音"}</button>
          <button class="pace-btn pause-sec-btn" data-pause-retry>重入此境</button>
          <button class="pace-btn pause-sec-btn" data-pause-menu>返回云深仙镇</button>
        </div>
      </div>
    `;

    this.root.querySelector("[data-pause-resume]")?.addEventListener("click", () => this.onResume());
    this.root.querySelector("[data-pause-extract]")?.addEventListener("click", () => this.onExtract?.());
    this.root.querySelector("[data-pause-mute]")?.addEventListener("click", () => this.onToggleMute());
    this.root.querySelector("[data-pause-retry]")?.addEventListener("click", () => this.onRetry());
    this.root.querySelector("[data-pause-menu]")?.addEventListener("click", () => this.onMenu());
    this.root.querySelectorAll("[data-pause-diff]").forEach((el) => {
      el.addEventListener("click", () => {
        this.onSetDifficulty?.((el as HTMLElement).dataset.pauseDiff as DifficultyId);
      });
    });
    this.root.querySelectorAll("[data-pause-pitch]").forEach((el) => {
      el.addEventListener("click", () => {
        this.onSetCameraPitch?.((el as HTMLElement).dataset.pausePitch as CameraPitchMode);
      });
    });
  }
}
