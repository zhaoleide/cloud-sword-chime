import { ARTS_DATA, FUSION_RECIPES, SCHOOL_META } from "../data/artsData";
import type { ArtId, FusionId, HudSnapshot } from "../types";
import { renderSkillIcon } from "./skillIcons";

export class BambooSlipModal {
  readonly root: HTMLDivElement;
  private readonly headingEl: HTMLDivElement;
  private readonly loadoutEl: HTMLDivElement;
  private readonly cardsEl: HTMLDivElement;
  private readonly footerEl: HTMLDivElement;
  private onPick: (idx: number) => void;
  private onReroll?: () => void;
  private lastSignature = "";

  constructor(onPick: (idx: number) => void, onReroll?: () => void) {
    this.onPick = onPick;
    this.onReroll = onReroll;
    this.root = document.createElement("div");
    this.root.className = "overlay-backdrop pointer-on";
    this.root.style.display = "none";
    this.root.innerHTML = `
      <div class="bamboo-wrap">
        <div class="bamboo-heading" data-heading>灵台顿悟 · 择一入道</div>
        <div class="bamboo-loadout-bar" data-loadout></div>
        <div class="bamboo-cards" data-cards></div>
        <div class="bamboo-footer" data-footer></div>
      </div>
    `;
    this.headingEl = this.root.querySelector("[data-heading]")!;
    this.loadoutEl = this.root.querySelector("[data-loadout]")!;
    this.cardsEl = this.root.querySelector("[data-cards]")!;
    this.footerEl = this.root.querySelector("[data-footer]")!;
  }

  private collectHighlightIds(snap: HudSnapshot): Set<string> {
    const hi = new Set<string>();
    if (snap.mode !== "levelup") return hi;
    for (const c of snap.choices) {
      hi.add(c.id);
      if (c.kind === "fusion") {
        const rec = FUSION_RECIPES.find((r) => r.id === (c.id as FusionId));
        if (rec) {
          if (Array.isArray(rec.requiredMainOrSub)) {
            rec.requiredMainOrSub.forEach((a) => hi.add(a));
          } else {
            hi.add(rec.requiredMainOrSub);
          }
          hi.add(rec.requiredPartner);
        }
      } else {
        const cid = c.id as ArtId;
        for (const rec of FUSION_RECIPES) {
          if (snap.fusions.some((f) => f.id === rec.id)) continue;
          const reqs = Array.isArray(rec.requiredMainOrSub)
            ? rec.requiredMainOrSub
            : [rec.requiredMainOrSub];
          if (reqs.includes(cid)) hi.add(rec.requiredPartner);
          if (rec.requiredPartner === cid) reqs.forEach((a) => hi.add(a));
        }
      }
    }
    return hi;
  }

  private renderLoadoutStrip(snap: HudSnapshot, highlights: Set<string>): void {
    const mkSlot = (
      item: HudSnapshot["mainArt"] | null,
      placeholder: string
    ) => {
      if (!item) {
        return `<div class="bamboo-slot is-empty"><span>${placeholder}</span></div>`;
      }
      const isMax = item.level >= item.maxLevel;
      const isHi = highlights.has(item.id);
      return `
        <div class="bamboo-slot${isMax ? " is-max" : ""}${isHi ? " is-highlighted" : ""}" style="--scol:${item.color}" title="${item.name} Lv.${item.level}/${item.maxLevel} — ${item.levelNote || item.summary}">
          ${renderSkillIcon(item.id, { size: 22, color: item.color, golden: isMax })}
          <div class="bamboo-slot-meta">
            <span class="bamboo-slot-name">${item.name}</span>
            <span class="bamboo-slot-lv">${isMax ? "满" : `${item.level}/${item.maxLevel}`}</span>
          </div>
        </div>
      `;
    };

    const fusionsHtml = snap.fusions
      .map(
        (f) => `
        <div class="bamboo-fusion-pill" title="合道 · 《${f.name}》：${f.description}">
          ${renderSkillIcon(f.id, { size: 18, color: f.color, golden: true })}
          <span>《${f.name}》</span>
        </div>`
      )
      .join("");

    this.loadoutEl.innerHTML = `
      <div class="bamboo-loadout-label">当前道途</div>
      <div class="bamboo-loadout-slots">
        ${mkSlot(snap.mainArt, "主")}
        <span class="dock-sep"></span>
        ${[0, 1, 2].map((i) => mkSlot(snap.subArts[i] ?? null, "辅")).join("")}
        <span class="dock-sep"></span>
        ${[0, 1, 2].map((i) => mkSlot(snap.passives[i] ?? null, "心")).join("")}
        ${fusionsHtml ? `<span class="dock-sep"></span>${fusionsHtml}` : ""}
      </div>
    `;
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

    const ownedSig = `${snap.mainArt.id}:${snap.mainArt.level}|${snap.subArts.map((a) => `${a.id}:${a.level}`).join(",")}|${snap.passives.map((a) => `${a.id}:${a.level}`).join(",")}|${snap.fusions.map((f) => f.id).join(",")}`;

    if (isEncounter) {
      const sig = `enc:${snap.encounterChoices.map((c) => c.id).join("|")}:${ownedSig}`;
      if (sig === this.lastSignature) return;
      this.lastSignature = sig;
      this.headingEl.textContent = "奇遇机缘 · 一念择道";
      this.renderLoadoutStrip(snap, new Set());
      this.footerEl.style.display = "none";
      this.footerEl.innerHTML = "";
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
          <div class="bamboo-card-header">
            ${renderSkillIcon(c.id, { size: 44, color: c.color, golden: false })}
            <div class="bamboo-card-heading">
              <div class="bamboo-title">${c.title}</div>
              <div class="bamboo-lv-badge is-enc">奇遇机缘</div>
            </div>
          </div>
          <div class="bamboo-desc">${c.description}</div>
          <div class="bamboo-hint ready-pill">${c.hint}</div>
        `;
        btn.addEventListener("click", () => this.onPick(idx));
        this.cardsEl.appendChild(btn);
      });
      return;
    }

    const sig = `lv:${snap.level}:${snap.rerollsLeft}:${snap.maxRerolls}:${ownedSig}:${snap.choices.map((c) => `${c.kind}-${c.id}-${c.levelAfter}-${c.fusionHint ?? ""}`).join("|")}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;
    this.headingEl.textContent = "灵台顿悟 · 择一入道";
    this.renderLoadoutStrip(snap, this.collectHighlightIds(snap));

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
      const artDef = c.kind === "art" ? ARTS_DATA[c.id as ArtId] : null;
      const isGolden = c.kind === "fusion" || Boolean(artDef && c.levelAfter >= artDef.maxLevel);
      const iconColor =
        c.kind === "fusion"
          ? "#e8c354"
          : artDef?.color ?? schoolMeta.color;
      const lvBadge =
        c.kind === "fusion"
          ? `<span class="bamboo-lv-badge is-gold">合道觉醒</span>`
          : c.isNew
            ? `<span class="bamboo-lv-badge is-new">新悟 Lv.1</span>`
            : artDef && c.levelAfter >= artDef.maxLevel
              ? `<span class="bamboo-lv-badge is-gold">圆满 Lv.${c.levelAfter}</span>`
              : `<span class="bamboo-lv-badge">Lv.${Math.max(1, c.levelAfter - 1)} → Lv.${c.levelAfter}</span>`;
      const hintHtml = c.fusionHint
        ? `<div class="bamboo-hint${c.fusionPartnerReady ? " ready-pill" : ""}">${c.fusionHint}</div>`
        : `<div class="bamboo-hint" style="opacity:0.62">静守灵台 · 可叠加至满重</div>`;
      btn.innerHTML = `
        <div class="bamboo-slot-tag">
          <span style="color:${c.kind === "fusion" ? "#e8c354" : darkEyebrow[c.school] || schoolMeta.color}">${schoolMeta.name} · ${c.slotLabel}</span>
          <span>键 ${idx + 1}</span>
        </div>
        <div class="bamboo-card-header">
          ${renderSkillIcon(c.id, { size: 44, color: iconColor, golden: isGolden })}
          <div class="bamboo-card-heading">
            <div class="bamboo-title">${c.title}</div>
            ${lvBadge}
          </div>
        </div>
        <div class="bamboo-desc">${c.description}</div>
        ${hintHtml}
      `;
      btn.addEventListener("click", () => this.onPick(idx));
      this.cardsEl.appendChild(btn);
    });

    this.footerEl.style.display = "flex";
    if (snap.maxRerolls > 0) {
      this.footerEl.innerHTML = `<button class="bamboo-reroll-btn" data-reroll ${snap.rerollsLeft > 0 ? "" : "disabled"}>逆天改命（R）· 剩 ${snap.rerollsLeft}/${snap.maxRerolls} 次</button>`;
      this.footerEl.querySelector("[data-reroll]")?.addEventListener("click", () => this.onReroll?.());
    } else {
      this.footerEl.innerHTML = `<span class="bamboo-reroll-tip">可在洞府「道躯修行」淬炼「逆天改命」解锁重掷</span>`;
    }
  }
}
