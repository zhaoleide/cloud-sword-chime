import * as THREE from "three";
import type { GroundLootSlot, SchoolId, WorldLabelItem } from "../types";

const MAX_POPUPS = 110;

function formatPopupAmount(amount: number): string {
  const n = Math.max(1, Math.round(amount));
  if (n >= 100000) return `${(n / 10000).toFixed(0)}万`;
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return String(n);
}

interface PopupSlot {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vy: number;
  text: string;
  tag: string;
  age: number;
  duration: number;
  isHeavy: boolean;
  isCounter: boolean;
  isBoss: boolean;
  color: string;
  stroke: string;
  fontSize: number;
}

const SCHOOL_POPUP_COLOR: Record<SchoolId, string> = {
  sword: "#A9F4EA",
  array: "#F4D16A",
  thunder: "#DEC4FF",
  fire: "#FF9260",
};

/**
 * Zero-GC, zero WebGL-draw-call 2D Canvas overlay for calligraphic ink damage numbers,
 * cinnabar seal crit/counter stamps (「破招」「惊鸿」「雷爆」「暴击」), and ground loot nameplates.
 */
export class FloatingCombatText {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly slots: PopupSlot[] = [];
  private cursor = 0;
  private activeCount = 0;
  private totalSpawned = 0;
  private normalThrottleClock = 0;
  private heavyThrottleClock = 0;
  private tagCooldown = 0;
  private readonly projVec = new THREE.Vector3();
  private cssW = 1280;
  private cssH = 720;
  private hasContent = false;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "combat-text-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.visibility = "hidden";
    this.ctx = this.canvas.getContext("2d")!;

    for (let i = 0; i < MAX_POPUPS; i++) {
      this.slots.push({
        active: false,
        wx: 0,
        wy: 0,
        wz: 0,
        vx: 0,
        vy: 0,
        text: "",
        tag: "",
        age: 0,
        duration: 0.72,
        isHeavy: false,
        isCounter: false,
        isBoss: false,
        color: "#F4EFE2",
        stroke: "#0E1114",
        fontSize: 15,
      });
    }
    this.resize(window.innerWidth, window.innerHeight);
  }

  get totalCount(): number {
    return this.totalSpawned;
  }

  resize(width: number, height: number): void {
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = w;
    this.cssH = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear(resetCounter = false): void {
    for (let i = 0; i < MAX_POPUPS; i++) {
      this.slots[i].active = false;
    }
    this.activeCount = 0;
    this.tagCooldown = 0;
    this.normalThrottleClock = 0;
    this.heavyThrottleClock = 0;
    if (resetCounter) this.totalSpawned = 0;
    this.ctx.clearRect(0, 0, this.cssW, this.cssH);
    this.canvas.style.visibility = "hidden";
    this.hasContent = false;
  }

  spawn(
    wx: number,
    wy: number,
    wz: number,
    amount: number,
    school: SchoolId,
    isHeavy: boolean,
    isCounter: boolean,
    isBoss = false,
    tag?: string
  ): void {
    // Smart throttling so AoE cleaves & 1000+ horde fights stay punchy and readable (no stamp wall!)
    if (!isHeavy && !isCounter && !isBoss) {
      if (this.activeCount > 24 && this.normalThrottleClock < 0.036) {
        return;
      }
      this.normalThrottleClock = 0;
    } else if (isHeavy && !isBoss && !isCounter) {
      if (this.activeCount >= 12 && this.heavyThrottleClock < 0.048) {
        return;
      }
      if (this.activeCount >= 14 && (this.totalSpawned % 3) !== 0) {
        this.totalSpawned += 1;
        return;
      }
      this.heavyThrottleClock = 0;
    }

    let resolvedTag = "";
    if (tag) {
      if (isCounter && this.tagCooldown <= 0.25) {
        resolvedTag = tag;
        this.tagCooldown = 0.36;
      } else if (tag === "暴击" && this.tagCooldown <= 0.05) {
        resolvedTag = tag;
        this.tagCooldown = 0.55;
      } else if (this.tagCooldown <= 0) {
        resolvedTag = tag;
        this.tagCooldown = 0.65;
      }
    }

    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_POPUPS;
    if (!slot.active) this.activeCount += 1;

    slot.active = true;
    slot.wx = wx + (Math.random() - 0.5) * (isBoss ? 1.6 : 0.7);
    slot.wy = wy + (Math.random() - 0.5) * 0.35;
    slot.wz = wz + (Math.random() - 0.5) * 0.45;
    slot.vx = (Math.random() - 0.5) * (isHeavy ? 1.4 : 0.85);
    slot.vy = isCounter || isBoss ? 2.45 : isHeavy ? 2.1 : 1.55;
    slot.text = formatPopupAmount(amount);
    slot.tag = resolvedTag;
    slot.age = 0;
    slot.duration = isCounter || isBoss ? 0.96 : isHeavy ? 0.78 : 0.56;
    slot.isHeavy = isHeavy;
    slot.isCounter = isCounter;
    slot.isBoss = isBoss;

    if (isCounter) {
      slot.color = "#FFDC64";
      slot.stroke = "#541313";
      slot.fontSize = 26;
    } else if (isBoss) {
      slot.color = "#FFD058";
      slot.stroke = "#1B0F0C";
      slot.fontSize = 23;
    } else if (tag === "暴击") {
      slot.color = "#FF9E44";
      slot.stroke = "#3B140E";
      slot.fontSize = 22;
    } else if (isHeavy) {
      slot.color = SCHOOL_POPUP_COLOR[school];
      slot.stroke = "#101418";
      slot.fontSize = 20;
    } else {
      slot.color = "#F3EEE2";
      slot.stroke = "#121619";
      slot.fontSize = 14;
    }
    this.totalSpawned += 1;
  }

  private renderGroundLootLabels(groundLoot: GroundLootSlot[], camera: THREE.PerspectiveCamera): number {
    const ctx = this.ctx;
    ctx.font = `700 12px "Noto Serif SC", "Songti SC", serif`;
    let drawn = 0;
    for (let i = 0; i < groundLoot.length && drawn < 10; i++) {
      const l = groundLoot[i];
      if (!l.active || !l.label) continue;
      // Show labels for equips, tomes, treasures, pills, or nearby drops
      if (l.kind === "stones" && l.age > 3.5) continue;
      this.projVec.set(l.x, l.y + 1.35, l.z).project(camera);
      if (this.projVec.z < -1 || this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * this.cssW;
      const sy = (-this.projVec.y * 0.5 + 0.5) * this.cssH;
      if (sx < -40 || sx > this.cssW + 40 || sy < -30 || sy > this.cssH + 30) continue;

      const textW = ctx.measureText(l.label).width;
      const padX = 7;
      const bh = 20;
      const bw = textW + padX * 2;
      ctx.save();
      ctx.fillStyle = "rgba(18, 20, 24, 0.80)";
      ctx.strokeStyle = l.colorHex;
      ctx.lineWidth = l.rarity === "divine" || l.rarity === "immortal" ? 1.8 : 1.1;
      ctx.fillRect(sx - bw * 0.5, sy - bh * 0.5, bw, bh);
      ctx.strokeRect(sx - bw * 0.5, sy - bh * 0.5, bw, bh);
      ctx.fillStyle = l.colorHex === "#8E9694" ? "#E8E2D4" : "#FAF4E6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(l.label, sx, sy + 0.5);
      ctx.restore();
      drawn += 1;
    }
    return drawn;
  }

  private renderWorldLabels(labels: WorldLabelItem[], camera: THREE.PerspectiveCamera): number {
    const ctx = this.ctx;
    let drawn = 0;
    for (let i = 0; i < labels.length; i++) {
      const lb = labels[i];
      this.projVec.set(lb.x, lb.y, lb.z).project(camera);
      if (this.projVec.z < -1 || this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * this.cssW;
      const sy = (-this.projVec.y * 0.5 + 0.5) * this.cssH;
      if (sx < -60 || sx > this.cssW + 60 || sy < -40 || sy > this.cssH + 40) continue;

      ctx.save();
      ctx.font = lb.prominent
        ? `700 13px "Noto Serif SC", "Songti SC", serif`
        : `600 12px "Noto Serif SC", "Songti SC", serif`;
      const tw = ctx.measureText(lb.text).width;
      const subW = lb.subText ? (() => { ctx.font = `500 10px "Noto Serif SC", "Songti SC", serif`; return ctx.measureText(lb.subText!).width; })() : 0;
      const bw = Math.max(tw, subW) + 16;
      const bh = lb.subText ? 34 : 22;
      ctx.fillStyle = lb.prominent ? "rgba(24, 28, 34, 0.90)" : "rgba(22, 24, 28, 0.78)";
      ctx.strokeStyle = lb.color;
      ctx.lineWidth = lb.prominent ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.roundRect(sx - bw * 0.5, sy - bh * 0.5, bw, bh, 4);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#F9F2E2";
      ctx.font = lb.prominent
        ? `700 13px "Noto Serif SC", "Songti SC", serif`
        : `600 12px "Noto Serif SC", "Songti SC", serif`;
      ctx.fillText(lb.text, sx, lb.subText ? sy - 6 : sy + 0.5);
      if (lb.subText) {
        ctx.font = `500 10px "Noto Serif SC", "Songti SC", serif`;
        ctx.fillStyle = lb.color;
        ctx.fillText(lb.subText, sx, sy + 9);
      }

      if (lb.badge) {
        const by = sy - bh * 0.5 - 12;
        ctx.fillStyle = lb.badge === "?" ? "#D9A82C" : lb.badge === "!" ? "#D94B2B" : "#2B7A78";
        ctx.strokeStyle = "#FFF8E6";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sx, by, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = lb.badge === "?" ? "#1E1912" : "#FFF8E6";
        ctx.font = `700 12px sans-serif`;
        ctx.fillText(lb.badge, sx, by + 0.5);
      }
      ctx.restore();
      drawn += 1;
    }
    return drawn;
  }

  updateAndRender(
    dt: number,
    camera: THREE.PerspectiveCamera,
    visible: boolean,
    groundLoot?: GroundLootSlot[],
    worldLabels?: WorldLabelItem[]
  ): void {
    if (!visible) {
      if (this.activeCount > 0) this.clear(false);
      else if (this.hasContent) this.ctx.clearRect(0, 0, this.cssW, this.cssH);
      if (this.hasContent) this.canvas.style.visibility = "hidden";
      this.hasContent = false;
      return;
    }
    this.normalThrottleClock += dt;
    this.heavyThrottleClock += dt;
    if (this.tagCooldown > 0) this.tagCooldown = Math.max(0, this.tagCooldown - dt);

    const ctx = this.ctx;
    // v7.3: the overlay is full-screen at up to DPR 2 — only wipe it when the
    // previous frame actually painted something (hasContent tracks that).
    if (this.hasContent) ctx.clearRect(0, 0, this.cssW, this.cssH);

    let drawn = 0;
    if (worldLabels && worldLabels.length > 0) {
      drawn += this.renderWorldLabels(worldLabels, camera);
    }

    if (groundLoot && groundLoot.length > 0) {
      drawn += this.renderGroundLootLabels(groundLoot, camera);
    }

    if (this.activeCount > 0) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      let live = 0;
      for (let i = 0; i < MAX_POPUPS; i++) {
        const s = this.slots[i];
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= s.duration) {
          s.active = false;
          continue;
        }
        live += 1;

        const t = s.age / s.duration;
        const curY = s.wy + s.vy * s.age - 0.85 * s.age * s.age;
        const curX = s.wx + s.vx * s.age;
        this.projVec.set(curX, curY, s.wz).project(camera);
        if (this.projVec.z < -1 || this.projVec.z > 1) continue;

        const sx = (this.projVec.x * 0.5 + 0.5) * this.cssW;
        const sy = (-this.projVec.y * 0.5 + 0.5) * this.cssH;
        if (sx < -60 || sx > this.cssW + 60 || sy < -40 || sy > this.cssH + 40) continue;

        const pop =
          t < 0.18 ? 1.45 - 0.45 * (t / 0.18) : t > 0.72 ? 1.0 - 0.12 * ((t - 0.72) / 0.28) : 1.0;
        const alpha = t < 0.62 ? 1.0 : Math.max(0, 1.0 - (t - 0.62) / 0.38);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sx, sy);
        ctx.scale(pop, pop);

        if (s.tag) {
          const stampText = s.tag;
          ctx.font = `700 ${Math.round(s.fontSize * 0.62)}px "Noto Serif SC", "Songti SC", "Kaiti SC", serif`;
          const tw = ctx.measureText(stampText).width + 10;
          const th = Math.round(s.fontSize * 0.82);
          ctx.fillStyle = s.isCounter ? "#B62420" : s.tag === "暴击" ? "#A84A14" : "#8E301E";
          ctx.strokeStyle = "#F5DE98";
          ctx.lineWidth = 1.2;
          ctx.fillRect(-tw * 0.5, -s.fontSize * 0.92 - th * 0.5, tw, th);
          ctx.strokeRect(-tw * 0.5, -s.fontSize * 0.92 - th * 0.5, tw, th);
          ctx.fillStyle = "#FAF0D4";
          ctx.fillText(stampText, 0, -s.fontSize * 0.92 + 0.5);
        }

        ctx.font = `${s.isHeavy || s.isCounter || s.isBoss ? "900" : "700"} ${s.fontSize}px "Kaiti SC", "Noto Serif SC", "Songti SC", serif`;
        ctx.lineJoin = "round";
        ctx.lineWidth = s.isHeavy || s.isCounter || s.isBoss ? 4.2 : 2.6;
        ctx.strokeStyle = s.stroke;
        ctx.strokeText(s.text, 0, 0);
        ctx.fillStyle = s.color;
        ctx.fillText(s.text, 0, 0);
        ctx.restore();
        drawn += 1;
      }
      this.activeCount = live;
    }

    if (drawn > 0) {
      if (!this.hasContent) {
        this.canvas.style.visibility = "visible";
        this.hasContent = true;
      }
    } else if (this.hasContent) {
      this.canvas.style.visibility = "hidden";
      this.hasContent = false;
    }
  }
}
