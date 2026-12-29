import { computeCultivationBonuses, IMMORTAL_FORM_NAMES } from "../data/artsData";
import { clampPointToStage } from "../data/stagesData";
import type { CultivationBonuses, ImmortalFormTier, PlayerActionState, RootId } from "../types";

export interface InputSnapshot {
  moveX: number;
  moveZ: number;
  dashPressed: boolean;
  shiftHeld?: boolean;
  mouseActive: boolean;
  mouseWorldX: number;
  mouseWorldZ: number;
}

export interface CleaveEvent {
  isFull: boolean;
  angle: number;
  x: number;
  z: number;
  intentSpent: number;
}

export class PlayerController {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vz = 0;
  facingX = 0;
  facingZ = -1;
  facingSign = 1;
  inTown = false;
  swordFlight = false;
  obstacleResolver: ((x: number, z: number, radius: number) => { x: number; z: number }) | null = null;
  heightGetter: ((x: number, z: number) => number) | null = null;
  platformChecker: ((x: number, z: number) => boolean) | null = null;

  hp = 120;
  maxHp = 120;
  invulnTimer = 0;
  hitFlash = 0;

  state: PlayerActionState = "idle";
  stillTimer = 0;
  meditateProgress = 0; // 0..1 entering stillness
  swordIntent = 0; // 0..1
  intentFullSignaled = false;

  dashTimer = 0;
  dashCooldown = 0;
  dashDirX = 0;
  dashDirZ = -1;
  windBuffTimer = 0;
  inTaijiSpring = false;
  inBloodFountain = false;
  lavaBuffTimer = 0;
  inStarNexus = false;
  chaosLawBonus = false;
  stageRimStyle: 0 | 1 | 2 | 3 = 0;
  stageSpeedBonus = 0;
  onCrossCauseway = false;

  cleaveFlashTimer = 0;
  armorMitigation = 0;
  extraRegenPerSec = 0;
  extraMoveSpeedBonus = 0;
  extraMagnetMult = 1;
  extraIntentBonus = 0;
  treasureInvuln = false;

  root: RootId = "sword_mind";
  rootLevel = 1;
  cultivation: CultivationBonuses = computeCultivationBonuses();
  formTier: ImmortalFormTier = 0;
  formName: string = IMMORTAL_FORM_NAMES[0];
  formTierSmooth = 0;
  schoolAuraHex = "#2B7A78";
  levelUpBurst = 0;

  damageTakenTotal = 0;
  healedTotal = 0;
  cleaveCount = 0;
  fullCleaveCount = 0;
  meditateTime = 0;

  reset(root: RootId, rootLevel: number, cultivation: CultivationBonuses = this.cultivation): void {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vz = 0;
    this.facingX = 0;
    this.facingZ = -1;
    this.facingSign = 1;
    this.root = root;
    this.rootLevel = rootLevel;
    this.cultivation = cultivation;
    const startTier: ImmortalFormTier =
      cultivation.totalRanks >= 34 ? 2 : cultivation.totalRanks >= 12 ? 1 : 0;
    this.formTier = startTier;
    this.formName = IMMORTAL_FORM_NAMES[startTier];
    this.formTierSmooth = startTier;
    this.levelUpBurst = 0;

    const bonusHp =
      (root === "mountain_still" ? rootLevel * 12 : root === "green_dao" ? rootLevel * 16 : 0) +
      this.cultivation.bonusMaxHp;
    this.maxHp = 120 + bonusHp;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlash = 0;

    this.state = "idle";
    this.stillTimer = 0;
    this.meditateProgress = 0;
    this.swordIntent = 0;
    this.intentFullSignaled = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.windBuffTimer = 0;
    this.inTaijiSpring = false;
    this.inBloodFountain = false;
    this.lavaBuffTimer = 0;
    this.inStarNexus = false;
    this.chaosLawBonus = false;
    this.onCrossCauseway = false;
    this.cleaveFlashTimer = 0;
    this.treasureInvuln = false;

    this.damageTakenTotal = 0;
    this.healedTotal = 0;
    this.cleaveCount = 0;
    this.fullCleaveCount = 0;
    this.meditateTime = 0;
  }

  applyMaxHpBonus(targetMaxHp: number): void {
    if (targetMaxHp > this.maxHp) {
      const diff = targetMaxHp - this.maxHp;
      this.maxHp = targetMaxHp;
      this.hp = Math.min(this.maxHp, this.hp + diff);
    }
  }

  getSpeedMultiplier(windStepLevel = 0): number {
    const rootBonus = this.root === "purple_body" ? this.rootLevel * 0.03 : 0;
    const windPassive = windStepLevel > 0 ? 0.1 + (windStepLevel - 1) * 0.05 : 0;
    const vortexBuff = this.windBuffTimer > 0 ? 0.28 : 0;
    const causeway = this.onCrossCauseway ? 0.1 : 0;
    return (
      1 +
      rootBonus +
      windPassive +
      vortexBuff +
      this.stageSpeedBonus +
      causeway +
      this.cultivation.moveSpeedBonus +
      this.extraMoveSpeedBonus
    );
  }

  getIntentChargeRate(swordHeartLevel: number, mainLevelBonus = 0): number {
    const base = 1 / 2.2; // ~2.2s to full 100% intent
    const rootMult = this.root === "sword_mind" ? 1 + this.rootLevel * 0.1 : 1;
    const passiveMult =
      swordHeartLevel > 0 ? 1 + 0.18 + (swordHeartLevel - 1) * 0.14 : 1;
    const springMult = this.inTaijiSpring ? 2.0 : 1.0;
    return (
      base *
      rootMult *
      passiveMult *
      (1 + mainLevelBonus) *
      (1 + this.cultivation.intentRateBonus + this.extraIntentBonus) *
      springMult
    );
  }

  getMeditationRadius(qiankunLevel: number, hasStarryFusion: boolean): number {
    const nexusMult = this.inStarNexus ? 1.35 : 1.0;
    if (hasStarryFusion) return 14.0 * nexusMult;
    const base = 6.2;
    const rootMult = this.root === "mountain_still" ? 1 + this.rootLevel * 0.08 : 1;
    const passiveMult =
      qiankunLevel > 0 ? 1 + 0.16 + (qiankunLevel - 1) * 0.12 : 1;
    return base * rootMult * passiveMult * nexusMult;
  }

  getMagnetRadius(qiankunLevel: number, hasStarryFusion: boolean): number {
    const rootMult =
      (this.root === "green_dao" ? 1 + this.rootLevel * 0.1 : 1) *
      this.cultivation.magnetMult *
      this.extraMagnetMult;
    const medR = this.getMeditationRadius(qiankunLevel, hasStarryFusion);
    return this.state === "meditating" ? medR * 2.4 * rootMult : 5.2 * rootMult;
  }

  getDamageReduction(qiankunLevel: number): number {
    const cultDr = Math.max(this.cultivation.baseDamageReduction, this.armorMitigation);
    if (this.state !== "meditating") return Math.min(0.68, cultDr);
    const base = 0.2;
    const rootBonus = this.root === "mountain_still" ? this.rootLevel * 0.05 : 0;
    const passiveBonus =
      qiankunLevel > 0 ? 0.06 + (qiankunLevel - 1) * 0.05 : 0;
    return Math.min(0.78, base + rootBonus + passiveBonus + cultDr);
  }

  takeDamage(amount: number, qiankunLevel: number): boolean {
    if (this.invulnTimer > 0 || this.dashTimer > 0 || this.treasureInvuln) return false;
    const dr = this.getDamageReduction(qiankunLevel);
    const actual = Math.max(1, amount * (1 - dr));
    this.hp = Math.max(0, this.hp - actual);
    this.damageTakenTotal += actual;
    this.invulnTimer = 0.55 + this.cultivation.bonusInvulnSec;
    this.hitFlash = 1.0;
    return true;
  }

  heal(amount: number): void {
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.healedTotal += Math.max(0, this.hp - prev);
  }

  grantFullIntent(): boolean {
    const wasFull = this.swordIntent >= 0.999;
    this.swordIntent = 1.0;
    if (!wasFull) {
      this.intentFullSignaled = true;
      return true;
    }
    return false;
  }

  update(
    dt: number,
    input: InputSnapshot,
    swordHeartLevel: number,
    greenGourdLevel: number,
    windStepLevel = 0,
    breathHarmonyLevel = 0,
    mainSwordIntentBonus = 0,
    stillnessRelic = false
  ): { cleave: CleaveEvent | null; justFilledIntent: boolean; dashedThisTick: boolean } {
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.4);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.windBuffTimer = Math.max(0, this.windBuffTimer - dt);
    this.lavaBuffTimer = Math.max(0, this.lavaBuffTimer - dt);
    this.cleaveFlashTimer = Math.max(0, this.cleaveFlashTimer - dt);

    let mx = input.moveX;
    let mz = input.moveZ;

    // Optional left-mouse guidance (release to meditate effortlessly)
    if (Math.hypot(mx, mz) < 0.05 && input.mouseActive) {
      const dx = input.mouseWorldX - this.x;
      const dz = input.mouseWorldZ - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.7) {
        mx = dx / dist;
        mz = dz / dist;
      }
    }

    const inputLen = Math.hypot(mx, mz);
    const isMovingInput = inputLen > 0.08;
    if (isMovingInput) {
      mx /= inputLen;
      mz /= inputLen;
      this.facingX = mx;
      this.facingZ = mz;
      if (Math.abs(mx) > 0.12) {
        this.facingSign = mx > 0 ? 1 : -1;
      }
    }

    let cleave: CleaveEvent | null = null;
    let justFilledIntent = false;
    let dashedThisTick = false;

    const dashCdFactor = windStepLevel > 0 ? Math.max(0.5, 1 - (0.15 + (windStepLevel - 1) * 0.075)) : 1;
    // Active dash or active unsheathe trigger via Space
    if (input.dashPressed && this.dashCooldown <= 0 && this.dashTimer <= 0) {
      if (!this.inTown && this.swordIntent >= 0.5) {
        cleave = this.consumeIntentCleave(breathHarmonyLevel);
      }
      this.dashDirX = isMovingInput ? mx : this.facingX;
      this.dashDirZ = isMovingInput ? mz : this.facingZ;
      this.dashTimer = 0.2;
      this.dashCooldown = (this.windBuffTimer > 0 ? 0.25 : 0.9) * dashCdFactor;
      this.stillTimer = 0;
      this.meditateProgress = 0;
      this.state = "dashing";
      dashedThisTick = true;
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = 24.5 * this.getSpeedMultiplier(windStepLevel);
      this.vx = this.dashDirX * dashSpeed;
      this.vz = this.dashDirZ * dashSpeed;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.state = "dashing";
    } else if (isMovingInput) {
      // Moving out of stillness with >=50% sword intent automatically unleashes!
      if (!this.inTown && this.swordIntent >= 0.5) {
        cleave = this.consumeIntentCleave(breathHarmonyLevel);
      }
      const isFlying = this.swordFlight || Boolean(input.shiftHeld);
      const baseSpeed = isFlying
        ? this.inTown ? 24.0 : 21.5
        : this.inTown ? 10.6 : 9.2;
      const speed = baseSpeed * this.getSpeedMultiplier(windStepLevel);
      this.vx = mx * speed;
      this.vz = mz * speed;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.stillTimer = 0;
      this.meditateProgress = Math.max(0, this.meditateProgress - dt * 5);
      this.state = !this.inTown && this.cleaveFlashTimer > 0.12 ? "cleaving" : "moving";
    } else if (this.inTown) {
      this.vx *= Math.pow(0.001, dt);
      this.vz *= Math.pow(0.001, dt);
      this.stillTimer = 0;
      this.meditateProgress = 0;
      this.swordIntent = 0;
      this.state = "idle";
    } else {
      // Decelerate and enter serene stillness after 0.35s (0.22s with jade_stillness relic)
      const stillThreshold = stillnessRelic ? 0.22 : 0.35;
      this.vx *= Math.pow(0.001, dt);
      this.vz *= Math.pow(0.001, dt);
      this.stillTimer += dt;
      this.meditateProgress = Math.min(1, this.stillTimer / stillThreshold);

      if (this.stillTimer >= stillThreshold) {
        this.state = "meditating";
        this.meditateTime += dt;
        const prevIntent = this.swordIntent;
        this.swordIntent = Math.min(
          1.0,
          this.swordIntent + dt * this.getIntentChargeRate(swordHeartLevel, mainSwordIntentBonus)
        );
        if (prevIntent < 0.999 && this.swordIntent >= 0.999 && !this.intentFullSignaled) {
          this.intentFullSignaled = true;
          justFilledIntent = true;
        }

        // Gentle meditation health regeneration from green dao root / gourd passive / taiji spring / relic / spring meridian
        const regen =
          (this.root === "green_dao" ? this.rootLevel * 0.6 : 0) +
          (greenGourdLevel > 0 ? 0.8 + greenGourdLevel * 0.65 : 0) +
          (this.inTaijiSpring ? 3.5 : 0) +
          (stillnessRelic ? 1.4 : 0) +
          this.cultivation.passiveRegenPerSec * 2.0;
        if (regen > 0) {
          this.heal(regen * dt);
        }
      } else {
        this.state = this.cleaveFlashTimer > 0.12 ? "cleaving" : "idle";
      }
    }

    // Continuous passive health regeneration from 青囊灵泉 / RPG gear / difficulty when not meditating
    if (this.state !== "meditating" && this.cultivation.passiveRegenPerSec + this.extraRegenPerSec > 0) {
      this.heal((this.cultivation.passiveRegenPerSec + this.extraRegenPerSec) * dt);
    } else if (this.state === "meditating" && this.extraRegenPerSec > 0) {
      this.heal(this.extraRegenPerSec * dt);
    }

    // Keep player outside solid obstacles and inside stage / town boundary (pier-aware coastal bay!)
    if (this.obstacleResolver) {
      const res = this.obstacleResolver(this.x, this.z, 0.72);
      this.x = res.x;
      this.z = res.z;
    }
    if (!this.inTown) {
      const onPier = this.platformChecker?.(this.x, this.z) ?? false;
      const clamped = clampPointToStage(this.x, this.z, this.stageRimStyle, 2.5, true, onPier);
      this.x = clamped.x;
      this.z = clamped.z;
    }
    const hover = this.swordFlight || Boolean(input.shiftHeld) ? 0.65 : 0;
    const targetY = (this.heightGetter ? this.heightGetter(this.x, this.z) : 0) + hover;
    this.y += (targetY - this.y) * Math.min(1, dt * 14);

    return { cleave, justFilledIntent, dashedThisTick };
  }

  private consumeIntentCleave(breathHarmonyLevel = 0): CleaveEvent {
    const spent = this.swordIntent;
    const isFull = spent >= 0.99;
    this.cleaveCount += 1;
    if (isFull) this.fullCleaveCount += 1;
    const refund = breathHarmonyLevel > 0 ? Math.min(0.26, 0.1 + (breathHarmonyLevel - 1) * 0.04) : 0;
    this.swordIntent = refund;
    this.intentFullSignaled = false;
    this.stillTimer = 0;
    this.meditateProgress = 0;
    this.cleaveFlashTimer = 0.34;
    return {
      isFull,
      angle: Math.atan2(this.facingZ, this.facingX),
      x: this.x,
      z: this.z,
      intentSpent: spent,
    };
  }
}
