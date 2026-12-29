import * as THREE from "three";
import type { DivineArtsSystem } from "../combat/DivineArtsSystem";
import type { PlayerController } from "../combat/PlayerController";
import type { RealmDirector } from "../combat/RealmDirector";
import type { GroundLootSlot } from "../types";

export const MAX_DYNAMIC_LIGHTS = 12;

export class DynamicLightPool {
  readonly positions: THREE.Vector4[] = [];
  readonly colors: THREE.Vector3[] = [];
  activeCount = 0;

  private readonly tmpCol = new THREE.Color();
  private readonly hexCache = new Map<string, [number, number, number]>();

  constructor() {
    for (let i = 0; i < MAX_DYNAMIC_LIGHTS; i++) {
      this.positions.push(new THREE.Vector4(0, 0, 0, 0));
      this.colors.push(new THREE.Vector3(0, 0, 0));
    }
  }

  private push(x: number, y: number, z: number, radius: number, r: number, g: number, b: number): boolean {
    if (this.activeCount >= MAX_DYNAMIC_LIGHTS) return false;
    const i = this.activeCount++;
    this.positions[i].set(x, y, z, radius);
    this.colors[i].set(r, g, b);
    return true;
  }

  private pushHex(x: number, y: number, z: number, radius: number, hex: string, intensity: number): boolean {
    // v7.3: hex strings repeat every frame — parse once, reuse linear RGB.
    let c = this.hexCache.get(hex);
    if (!c) {
      this.tmpCol.set(hex);
      c = [this.tmpCol.r, this.tmpCol.g, this.tmpCol.b];
      if (this.hexCache.size < 256) this.hexCache.set(hex, c);
    }
    return this.push(x, y, z, radius, c[0] * intensity, c[1] * intensity, c[2] * intensity);
  }

  update(
    elapsed: number,
    player: PlayerController,
    arts: DivineArtsSystem,
    director: RealmDirector,
    groundLoot?: GroundLootSlot[]
  ): void {
    this.activeCount = 0;

    // 1. Player evolution / sword-intent / ascension pillar light
    const burst = player.levelUpBurst;
    const cleaveBoost = player.cleaveFlashTimer > 0.02 ? 0.55 : 0;
    const playerRad = 6.2 + player.formTierSmooth * 0.9 + burst * 2.8 + cleaveBoost * 1.8;
    const playerInt =
      0.46 +
      player.formTierSmooth * 0.11 +
      player.swordIntent * 0.20 +
      burst * 0.62 +
      cleaveBoost * 0.45;
    this.pushHex(player.x, 1.4, player.z, playerRad, player.schoolAuraHex, playerInt);

    // 2. Active slash cleaves (up to 2)
    let slashes = 0;
    for (let i = 0; i < arts.slashArcs.length && slashes < 2; i++) {
      const arc = arts.slashArcs[i];
      if (arc.life <= 0) continue;
      const ratio = Math.min(1, arc.life / Math.max(0.01, arc.maxLife));
      const sx = arc.x + Math.cos(arc.angle) * arc.radius * 0.48;
      const sz = arc.z + Math.sin(arc.angle) * arc.radius * 0.48;
      this.pushHex(
        sx,
        1.1,
        sz,
        arc.radius * 1.45,
        arc.isFullCleave ? "#F2C654" : arc.color,
        (arc.isFullCleave ? 1.45 : 1.05) * ratio
      );
      slashes += 1;
    }

    // 3. Lightning bolts (up to 3)
    let bolts = 0;
    for (let i = 0; i < arts.lightningBolts.length && bolts < 3; i++) {
      const b = arts.lightningBolts[i];
      if (b.life <= 0) continue;
      const ratio = Math.min(1, b.life / Math.max(0.01, b.maxLife));
      const flicker = 0.85 + 0.15 * Math.sin(elapsed * 65 + i * 7);
      this.pushHex(b.x2, 1.3, b.z2, b.isDivine ? 12.0 : 9.5, b.color || "#B89EFF", 1.75 * ratio * flicker);
      bolts += 1;
    }

    // 4. Falling / erupting meteors (up to 3)
    let mets = 0;
    for (let i = 0; i < arts.meteors.length && mets < 3; i++) {
      const m = arts.meteors[i];
      if (!m.active) continue;
      if (m.age < m.flightDuration) {
        const t = m.age / Math.max(0.001, m.flightDuration);
        const mx = m.startX + (m.targetX - m.startX) * t;
        const my = Math.max(0.8, m.startY * (1 - t));
        const mz = m.startZ + (m.targetZ - m.startZ) * t;
        this.push(mx, my, mz, 9.2, 1.55, 0.56, 0.18);
      } else {
        const prog = (m.age - m.flightDuration) / Math.max(0.001, m.aftermathDuration);
        const fade = Math.max(0, 1 - prog);
        this.push(m.targetX, 1.6, m.targetZ, 10.5, 1.85 * fade, 0.62 * fade, 0.18 * fade);
      }
      mets += 1;
    }

    // 5. Fill remaining slots with blooming lotuses, sky swords, hazards, active boss, projectiles, high-tier loot
    for (let i = 0; i < arts.bloomLotuses.length && this.activeCount < MAX_DYNAMIC_LIGHTS; i++) {
      const bl = arts.bloomLotuses[i];
      if (!bl.active) continue;
      const prog = bl.age / Math.max(0.001, bl.duration);
      const fade = Math.max(0, 1 - prog * prog);
      this.push(
        bl.x,
        0.9,
        bl.z,
        bl.radius * 1.45,
        bl.r * 1.15 * fade,
        bl.g * 1.15 * fade,
        bl.b * 1.15 * fade
      );
    }

    for (let i = 0; i < arts.skySwords.length && this.activeCount < MAX_DYNAMIC_LIGHTS; i++) {
      const sw = arts.skySwords[i];
      if (!sw.active) continue;
      const total = sw.dropDuration + sw.holdDuration + sw.fadeDuration;
      const fade = Math.max(0, 1 - Math.max(0, sw.age - sw.dropDuration - sw.holdDuration) / Math.max(0.01, sw.fadeDuration));
      if (sw.age < total) {
        const rad = sw.isColossal ? 14.0 : 6.8;
        const int = sw.isColossal ? 1.45 : 0.72;
        this.push(sw.x, 1.4, sw.z, rad, sw.colorR * int * fade, sw.colorG * int * fade, sw.colorB * int * fade);
      }
    }

    for (let i = 0; i < arts.hazards.length && this.activeCount < MAX_DYNAMIC_LIGHTS; i++) {
      const h = arts.hazards[i];
      if (!h.active) continue;
      if (h.kind === "fire_pool" || h.kind === "thunder_pond" || h.kind === "array_pillar") {
        const pulse = 0.8 + 0.2 * Math.sin(elapsed * 6 + i * 2.1);
        this.pushHex(h.x, 0.9, h.z, h.radius * 1.85, h.color, 0.95 * pulse);
      }
    }

    if (director.tribulation.active && director.tribulation.bossKind !== "none" && this.activeCount < MAX_DYNAMIC_LIGHTS) {
      const t = director.tribulation;
      this.push(t.bossX, 2.2, t.bossZ, 12.0, 0.92, 0.62, 0.42);
    }

    if (groundLoot) {
      for (let i = 0; i < groundLoot.length && this.activeCount < MAX_DYNAMIC_LIGHTS; i++) {
        const l = groundLoot[i];
        if (!l.active) continue;
        if (l.rarity === "epic" || l.rarity === "immortal" || l.rarity === "divine") {
          const pulse = 0.8 + 0.2 * Math.sin(elapsed * 5 + i * 1.4);
          this.pushHex(l.x, 1.0, l.z, l.rarity === "divine" ? 7.2 : 5.4, l.colorHex, 0.88 * pulse);
        }
      }
    }

    for (let i = 0; i < arts.projectiles.length && this.activeCount < MAX_DYNAMIC_LIGHTS; i++) {
      const p = arts.projectiles[i];
      if (!p.active) continue;
      if (p.kind === "fire_orb_toss" || p.kind === "thunder_bolt_shot" || p.kind === "sword_arc") {
        this.pushHex(p.x, 0.8, p.z, 5.2, p.color, 0.72);
      }
    }

    // Zero out inactive light slots
    for (let i = this.activeCount; i < MAX_DYNAMIC_LIGHTS; i++) {
      this.positions[i].set(0, 0, 0, 0);
      this.colors[i].set(0, 0, 0);
    }
  }
}
