import { SCHOOL_META } from "../data/artsData";
import type { HudSnapshot } from "../types";

export class BambooSlipModal {
  readonly root: HTMLDivElement;
  private readonly headingEl: HTMLDivElement;
  private readonly cardsEl: HTMLDivElement;
  private onPick: (idx: number) => void;
  private lastSignature = "";

  constructor(onPick: (idx: number) => void) {
    this.onPick = onPick;
    this.root = document.createElement("div");
    this.root.className = "overlay-backdrop pointer-on";
    this.root.style.display = "none";
    this.root.innerHTML = `
      <div class="bamboo-wrap">
        <div class="bamboo-heading" data-heading>灵台顿悟 · 择一入道</div>
        <div class="bamboo-cards" data-cards></div>
      </div>
    `;
    this.headingEl = this.root.querySelector("[data-heading]")!;
    this.cardsEl = this.root.querySelector("[data-cards]")!;
  }

  render(snap: HudSnapshot): void {
    const isLevelup = snap.mode === "levelup" && snap.choices.length > 0;
    const isEncounter = snap.mode === "encounter" && snap.encounterChoices.length > 0;
    const show = isLevelup || isEncounter;
    this.root.style.display = show ? "flex" : "none";
    if (!show) {
      this.lastSignature = "";
      return;
    }

    if (isEncounter) {
      const sig = `enc:${snap.encounterChoices.map((c) => c.id).join("|")}`;
      if (sig === this.lastSignature) return;
      this.lastSignature = sig;
      this.headingEl.textContent = "奇遇机缘 · 一念择道";
      this.cardsEl.innerHTML = "";
      snap.encounterChoices.forEach((c, idx) => {
        const btn = document.createElement("button");
        btn.className = "bamboo-card is-encounter";
        btn.dataset.choiceIndex = String(idx);
        btn.innerHTML = `
          <div class="bamboo-slot-tag">
            <span style="color:${c.color}">${c.tag}</span>
            <span>键 ${idx + 1}</span>
          </div>
          <div class="bamboo-title">${c.title}</div>
          <div class="bamboo-desc">${c.description}</div>
          <div class="bamboo-hint ready-pill">${c.hint}</div>
        `;
        btn.addEventListener("click", () => this.onPick(idx));
        this.cardsEl.appendChild(btn);
      });
      return;
    }

    const sig = `lv:${snap.level}:${snap.choices.map((c) => `${c.kind}-${c.id}-${c.levelAfter}-${c.fusionHint ?? ""}`).join("|")}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;
    this.headingEl.textContent = "灵台顿悟 · 择一入道";

    this.cardsEl.innerHTML = "";
    snap.choices.forEach((c, idx) => {
      const btn = document.createElement("button");
      btn.className = `bamboo-card${c.kind === "fusion" ? " is-fusion" : ""}`;
      btn.dataset.choiceIndex = String(idx);
      const schoolMeta = SCHOOL_META[c.school];
      const darkEyebrow: Record<string, string> = {
        sword: "#174b49",
        array: "#73530c",
        thunder: "#3f2f6d",
        fire: "#842317",
      };
      const hintHtml = c.fusionHint
        ? `<div class="bamboo-hint${c.fusionPartnerReady ? " ready-pill" : ""}">${c.fusionHint}</div>`
        : `<div class="bamboo-hint" style="opacity:0.62">静守灵台 · 可叠加至满重</div>`;
      btn.innerHTML = `
        <div class="bamboo-slot-tag">
          <span style="color:${c.kind === "fusion" ? "#e8c354" : darkEyebrow[c.school] || schoolMeta.color}">${schoolMeta.name} · ${c.slotLabel}</span>
          <span>键 ${idx + 1}</span>
        </div>
        <div class="bamboo-title">${c.title}${c.kind === "art" ? ` <span style="font-size:14px;opacity:0.75">Lv.${c.levelAfter}</span>` : ""}</div>
        <div class="bamboo-desc">${c.description}</div>
        ${hintHtml}
      `;
      btn.addEventListener("click", () => this.onPick(idx));
      this.cardsEl.appendChild(btn);
    });
  }
}
