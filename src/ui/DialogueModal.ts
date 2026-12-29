import type { ActiveDialogueHud, CavePanelTab } from "../types";

export interface DialogueHandlers {
  onClose: () => void;
  onOpenCaveTab: (tab: CavePanelTab) => void;
  onClaimQuest: () => void;
  onGoQuestTarget: () => void;
}

export class DialogueModal {
  readonly root: HTMLDivElement;
  private readonly handlers: DialogueHandlers;
  private lastSig = "";

  constructor(handlers: DialogueHandlers) {
    this.handlers = handlers;
    this.root = document.createElement("div");
    this.root.className = "dialogue-backdrop pointer-on";
    this.root.style.display = "none";
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root) {
        this.handlers.onClose();
      }
    });
  }

  render(dialogue: ActiveDialogueHud | null): void {
    if (!dialogue) {
      this.root.style.display = "none";
      this.lastSig = "";
      return;
    }
    this.root.style.display = "flex";

    const sig = JSON.stringify({
      npcId: dialogue.npcId,
      lines: dialogue.lines,
      q: dialogue.questSection
        ? {
            t: dialogue.questSection.title,
            r: dialogue.questSection.ready,
            o: dialogue.questSection.objectives.map((o) => `${o.current}/${o.target}`),
          }
        : null,
    });
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    const q = dialogue.questSection;
    const questHtml = q
      ? `
        <div class="dialogue-quest-box${q.ready ? " is-ready" : ""}">
          <div class="dialogue-quest-head">
            <span class="dq-badge">${q.ready ? "可交付" : "主线进行中"}</span>
            <span class="dq-title">${q.title}</span>
          </div>
          <div class="dialogue-quest-objs">
            ${q.objectives
              .map(
                (o) => `
                <div class="dq-obj${o.done ? " done" : ""}">
                  <span class="dq-check">${o.done ? "✓" : "○"}</span>
                  <span class="dq-label">${o.label}</span>
                  <span class="dq-count">${Math.min(o.current, o.target)} / ${o.target}</span>
                </div>
              `
              )
              .join("")}
          </div>
          <div class="dialogue-quest-reward">任务赐宝：<b>${q.rewardText}</b></div>
        </div>
      `
      : "";

    const primaryActionHtml = q
      ? q.ready
        ? `<button type="button" class="primary-ink-btn dlg-gold-btn" data-claim-quest>交付领奖</button>`
        : `<button type="button" class="primary-ink-btn" data-quest-go>${q.targetMode === "town" ? "前往炼器" : "前往目标"}</button>`
      : dialogue.caveTab
        ? `<button type="button" class="primary-ink-btn" data-dialogue-open-tab="${dialogue.caveTab}">${dialogue.actionLabel ?? "打开界面"}</button>`
        : "";

    this.root.innerHTML = `
      <div class="dialogue-scroll" style="--ncolor:${dialogue.npcColor}">
        <div class="dialogue-header">
          <div class="dialogue-seal" style="border-color:${dialogue.npcColor};color:${dialogue.npcColor}">${dialogue.npcName.slice(0, 1)}</div>
          <div class="dialogue-meta">
            <div class="dialogue-name">${dialogue.npcName}</div>
            <div class="dialogue-title">${dialogue.npcTitle}</div>
          </div>
          <button type="button" class="dlg-close-x" data-dialogue-close title="关闭 (Esc)">×</button>
        </div>
        <div class="dialogue-lines">
          ${dialogue.lines.map((line) => `<p>${line}</p>`).join("")}
        </div>
        ${questHtml}
        <div class="dialogue-actions">
          ${primaryActionHtml}
          <button type="button" class="pace-btn dlg-leave-btn" data-dialogue-close>告辞 (Esc)</button>
        </div>
      </div>
    `;

    this.root.querySelectorAll("[data-dialogue-close]").forEach((el) => {
      el.addEventListener("click", () => this.handlers.onClose());
    });
    this.root.querySelector("[data-dialogue-open-tab]")?.addEventListener("click", (e) => {
      const tab = (e.currentTarget as HTMLElement).dataset.dialogueOpenTab as CavePanelTab;
      if (tab) this.handlers.onOpenCaveTab(tab);
    });
    this.root.querySelector("[data-claim-quest]")?.addEventListener("click", () => {
      this.handlers.onClaimQuest();
    });
    this.root.querySelector("[data-quest-go]")?.addEventListener("click", () => {
      this.handlers.onGoQuestTarget();
    });
  }
}
