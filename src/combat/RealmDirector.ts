import { ARENA_RADIUS, getDurationScale } from "../data/realmsData";
import {
  computeStageEnemyMultipliers,
  getChapterByStage,
  RPG_REALMS_DATA,
  SECRET_REALMS_DATA,
} from "../data/rpgData";
import { clampPointToStage, getStageDef } from "../data/stagesData";
import type {
  ActiveProjectile,
  BossKind,
  DifficultyId,
  HazardCircle,
  MonsterKind,
  PaceMode,
  RealmId,
  RunKind,
  SecretRealmId,
  StageId,
  StageZone,
  TribulationState,
} from "../types";
import type { HordeManager, KillCallbackPayload } from "./HordeManager";
import type { PlayerController } from "./PlayerController";

export function isFinalAscensionBoss(kind: BossKind): boolean {
  return kind !== "none" && kind !== "heart_sword" && kind !== "inner_demon";
}

export interface DirectorCallbacks {
  onKill: (payload: KillCallbackPayload) => void;
  onPlayerHit: (damage: number) => void;
  onBorrowThunder: () => void;
  onThunderStrike: (x: number, z: number) => void;
  onBreakthrough: (realm: RealmId, title: string, grantBiasLevelup: boolean) => void;
  onVictory: () => void;
  onSecretWaveBossKilled?: (x: number, z: number, wave: number) => void;
  onFrostBurst?: (x: number, z: number) => void;
  onSteleBurst?: (x: number, z: number) => void;
  onZoneBlast?: (kind: "lava" | "abyss" | "lotus" | "cloud" | "star" | "thunder" | "chaos", x: number, z: number) => void;
  onBossPhaseChange?: (bossKind: BossKind, phase: number) => void;
  onEncounterOpen?: () => void;
  onNotice?: (text: string, duration: number) => void;
}

export interface RpgRunConfig {
  runKind: RunKind;
  difficulty: DifficultyId;
  targetEnemyLevel: number;
  secretRealmId?: SecretRealmId;
  chapterAlreadyCleared?: boolean;
  tribulationRealmIndex?: number;
}

export class RealmDirector {
  stageId: StageId = "terrace";
  calamityLevel = 0;
  progressionElapsed = 0; // Pauses while a Boss is active so milestones never overwrite Bosses!
  tribulation: TribulationState = this.createIdleTribulation();
  readonly hazards: HazardCircle[] = [];
  readonly enemyProjectiles: ActiveProjectile[] = [];
  readonly zones: StageZone[] = [];

  // v5.0 RPG state
  runKind: RunKind = "campaign";
  difficulty: DifficultyId = "normal";
  secretRealmId: SecretRealmId = "beast_blood_pool";
  targetEnemyLevel = 1;
  chapterKills = 0;
  killsToBoss = 45;
  chapterAlreadyCleared = false;
  bossSummoned = false;
  secretWave = 1;
  secretWaveKills = 0;
  secretWaveBossSpawned = false;
  tribulationRealmIndex = 0;
  private encounterSpawnedRpg = false;

  private readonly enemyProjPool: ActiveProjectile[] = [];
  private spawnTimer = 0.25;
  private zoneSpawnTimer = 2.0;
  private nextZoneId = 1;
  private thunderWaveTimer = 0;
  private bossActionCount = 0;
  private readonly queryBuf: number[] = [];

  get subjugationPct(): number {
    if (this.runKind !== "campaign") return 0;
    return Math.min(1, this.chapterKills / Math.max(1, this.killsToBoss));
  }

  get bossReadyToSummon(): boolean {
    if (this.runKind !== "campaign" || this.bossSummoned) return false;
    return this.chapterAlreadyCleared || this.subjugationPct >= 0.35;
  }

  private clampToRealm(x: number, z: number, margin = 18): { x: number; z: number } {
    return clampPointToStage(x, z, getStageDef(this.stageId).rimStyle, margin, true, false);
  }

  private createIdleTribulation(): TribulationState {
    return {
      active: false,
      id: "none",
      title: "",
      subtitle: "",
      bannerTimer: 0,
      progress: 0,
      bossKind: "none",
      bossName: "",
      bossHp: 0,
      bossMaxHp: 1,
      bossX: 0,
      bossZ: -12,
      bossPhase: 1,
      bossHitFlash: 0,
      bossRecoilX: 0,
      bossAttackTimer: 2.0,
      waveCount: 0,
      maxWaves: 0,
    };
  }

  getEnemyMultipliers(): { hpMult: number; dmgMult: number; spdMult: number } {
    return computeStageEnemyMultipliers(this.targetEnemyLevel, this.difficulty);
  }

  private getWorldHpMult(): number {
    return this.getEnemyMultipliers().hpMult;
  }

  private getWorldDmgMult(): number {
    return this.getEnemyMultipliers().dmgMult;
  }

  private getCalamityHpMult(): number {
    return 1 + this.calamityLevel * 0.14;
  }

  private getCalamitySpeedMult(): number {
    return this.getEnemyMultipliers().spdMult * (1 + this.calamityLevel * 0.02);
  }

  private getCalamityDmgMult(): number {
    return 1 + this.calamityLevel * 0.08;
  }

  private acquireEnemyProj(
    x: number,
    z: number,
    vx: number,
    vz: number,
    radius: number,
    life: number,
    damage: number,
    angle: number,
    color: string,
    fromBoss = false
  ): void {
    // Hard cap keeps all damaging bullets strictly visible (renderer holds 120; bosses reserve top 40 slots!)
    const cap = fromBoss ? 120 : 80;
    if (this.enemyProjectiles.length >= cap) return;
    const p = this.enemyProjPool.pop();
    if (p) {
      p.active = true;
      p.kind = "enemy_orb";
      p.x = x;
      p.z = z;
      p.vx = vx;
      p.vz = vz;
      p.radius = radius;
      p.life = life;
      p.maxLife = life;
      p.damage = damage;
      p.angle = angle;
      p.color = color;
      p.pierce = 1;
      p.hitIds.clear();
      this.enemyProjectiles.push(p);
    } else {
      this.enemyProjectiles.push({
        active: true,
        kind: "enemy_orb",
        x,
        z,
        vx,
        vz,
        radius,
        life,
        maxLife: life,
        damage,
        angle,
        color,
        pierce: 1,
        hitIds: new Set<number>(),
      });
    }
  }

  private releaseEnemyProjAt(idx: number): void {
    const [p] = this.enemyProjectiles.splice(idx, 1);
    if (p && this.enemyProjPool.length < 180) {
      p.active = false;
      p.hitIds.clear();
      this.enemyProjPool.push(p);
    }
  }

  reset(
    stageId: StageId = "terrace",
    calamityLevel = 0,
    spawnFortuneShrine = false,
    rpgCfg?: RpgRunConfig
  ): void {
    this.stageId = stageId;
    this.calamityLevel = Math.max(0, Math.min(9, calamityLevel));
    this.progressionElapsed = 0;
    this.tribulation = this.createIdleTribulation();
    this.hazards.length = 0;
    while (this.enemyProjectiles.length > 0) {
      this.releaseEnemyProjAt(this.enemyProjectiles.length - 1);
    }
    this.zones.length = 0;
    this.spawnTimer = 0.2;
    this.zoneSpawnTimer = 2.0;
    this.nextZoneId = 1;
    this.thunderWaveTimer = 0;
    this.bossActionCount = 0;

    // RPG state reset
    this.runKind = rpgCfg?.runKind ?? "campaign";
    this.difficulty = rpgCfg?.difficulty ?? "normal";
    this.secretRealmId = rpgCfg?.secretRealmId ?? "beast_blood_pool";
    const ch = getChapterByStage(stageId);
    this.targetEnemyLevel = Math.max(1, rpgCfg?.targetEnemyLevel ?? ch.recLevel);
    this.chapterKills = 0;
    this.killsToBoss = ch.killsToBoss;
    this.chapterAlreadyCleared = Boolean(rpgCfg?.chapterAlreadyCleared);
    this.bossSummoned = false;
    this.secretWave = 1;
    this.secretWaveKills = 0;
    this.secretWaveBossSpawned = false;
    this.tribulationRealmIndex = rpgCfg?.tribulationRealmIndex ?? 0;
    this.encounterSpawnedRpg = false;

    this.seedInitialZones();
    if (spawnFortuneShrine) {
      this.spawnEncounterShrine(0, -10.5);
    }
  }

  private seedInitialZones(): void {
    const def = getStageDef(this.stageId);
    const pushSpot = (
      kind: StageZone["kind"],
      x: number,
      z: number,
      radius: number,
      life = 9999,
      vx = 0,
      vz = 0,
      color = def.accentColor
    ) => {
      const p = this.clampToRealm(x, z, 18);
      this.zones.push({
        id: this.nextZoneId++,
        kind,
        x: p.x,
        z: p.z,
        vx,
        vz,
        radius,
        charge: 0,
        cooldown: 0,
        life,
        maxLife: life,
        color,
      });
    };

    const ring6 = [
      { x: 11, z: -7 },
      { x: -14, z: 9 },
      { x: 128, z: -112 },
      { x: -136, z: -102 },
      { x: 124, z: 126 },
      { x: -122, z: 138 },
    ];

    switch (this.stageId) {
      case "terrace":
        for (const s of [{ x: 8, z: -6 }, { x: -112, z: -96 }, { x: 122, z: -104 }, { x: -132, z: 118 }, { x: 142, z: 108 }]) {
          pushSpot("taiji_spring", s.x, s.z, 4.4, 36);
        }
        break;
      case "bamboo": {
        const rings = [12, 86, 128, 168, 210, 248, 282];
        for (let i = 0; i < rings.length; i++) {
          const a = (i / rings.length) * Math.PI * 2 + (i === 0 ? -0.4 : 0.25);
          pushSpot("bamboo_vortex", Math.cos(a) * rings[i], Math.sin(a) * rings[i], 3.8, 9999, Math.cos(a + 1.2) * 3.0, Math.sin(a + 1.2) * 3.0);
        }
        break;
      }
      case "sword_tomb":
        for (const s of [{ x: 0, z: -14 }, { x: 96, z: -88 }, { x: -108, z: -76 }, { x: 168, z: 54 }, { x: -162, z: 94 }, { x: 38, z: -176 }, { x: -46, z: 184 }]) {
          pushSpot("sword_stele", s.x, s.z, 4.4);
        }
        break;
      case "lava_hell":
        for (const s of ring6) pushSpot("lava_geyser", s.x, s.z, 4.8, 9999, 0, 0, "#F06424");
        break;
      case "blood_sea":
        for (const s of [{ x: 0, z: -12 }, { x: 0, z: 142 }, { x: 0, z: -162 }, { x: 146, z: 0 }, { x: -146, z: 0 }, { x: 112, z: 112 }]) {
          pushSpot("blood_fountain", s.x, s.z, 5.0, 9999, 0, 0, "#D4364A");
        }
        break;
      case "demon_abyss":
        for (const s of ring6) pushSpot("abyss_obelisk", s.x, s.z, 4.6, 9999, 0, 0, "#9E6BFF");
        break;
      case "frost_abyss":
        for (const s of ring6) pushSpot("frost_lotus", s.x, s.z, 5.0, 34);
        break;
      case "jade_lotus":
        for (const s of [{ x: 0, z: -12 }, { x: 0, z: 138 }, { x: 144, z: 0 }, { x: -144, z: 0 }, { x: 108, z: -116 }, { x: -112, z: 116 }]) {
          pushSpot("celestial_lotus", s.x, s.z, 4.8, 9999, 0, 0, "#4AD0B8");
        }
        break;
      case "rosy_palace":
        for (const s of [{ x: 10, z: -8 }, { x: -14, z: -5 }, { x: 98, z: -98 }, { x: -98, z: -98 }, { x: 98, z: 98 }, { x: -98, z: 98 }, { x: 0, z: -168 }]) {
          pushSpot("cloud_conduit", s.x, s.z, 4.4, 9999, 0, 0, "#EAB24B");
        }
        break;
      case "star_altar":
        for (const s of [{ x: 0, z: -12 }, { x: 0, z: 156 }, { x: 0, z: -166 }, { x: 148, z: 0 }, { x: -148, z: 0 }]) {
          pushSpot("star_nexus", s.x, s.z, 5.0, 9999, 0, 0, "#F5CA5C");
        }
        break;
      case "thunder_court":
        for (const s of ring6) pushSpot("thunder_pillar", s.x, s.z, 4.6, 9999, 0, 0, "#BD8BFF");
        break;
      case "primordial_chaos":
        for (const s of ring6) pushSpot("chaos_eye", s.x, s.z, 5.2, 9999, 0, 0, "#EBC45E");
        break;
    }
  }

  spawnEncounterShrine(x: number, z: number): StageZone {
    const p = this.clampToRealm(x, z, 18);
    const zObj: StageZone = {
      id: this.nextZoneId++,
      kind: "encounter_shrine",
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      radius: 3.6,
      charge: 0,
      cooldown: 0,
      life: 9999,
      maxLife: 9999,
      color: "#D6AE45",
    };
    this.zones.push(zObj);
    return zObj;
  }

  shootEnemyOrb(x: number, z: number, angle: number, speed: number, damage: number, color: string): void {
    this.acquireEnemyProj(x, z, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.56, 3.2, damage, angle, color, false);
  }

  chargeSteleAt(x: number, z: number, amount: number, cb: DirectorCallbacks): void {
    if (this.stageId !== "sword_tomb") return;
    for (const zObj of this.zones) {
      if (zObj.kind !== "sword_stele" || zObj.cooldown > 0) continue;
      if (Math.hypot(x - zObj.x, z - zObj.z) <= zObj.radius + 1.2) {
        zObj.charge = Math.min(1, zObj.charge + amount);
        if (zObj.charge >= 1) {
          zObj.charge = 0;
          zObj.cooldown = 5.5;
          cb.onSteleBurst?.(zObj.x, zObj.z);
          cb.onNotice?.("古剑共鸣 · 八方剑影", 1.8);
        }
      }
    }
  }

  isInsideBambooVortex(x: number, z: number): boolean {
    if (this.stageId !== "bamboo") return false;
    return this.zones.some(
      (zObj) => zObj.kind === "bamboo_vortex" && Math.hypot(x - zObj.x, z - zObj.z) <= zObj.radius
    );
  }

  damageBoss(amount: number, cb: DirectorCallbacks, recoilDirX = 0): void {
    const t = this.tribulation;
    if (!t.active || t.bossKind === "none" || t.bossHp <= 0) return;
    t.bossHp = Math.max(0, t.bossHp - amount);
    t.bossHitFlash = 1.0;
    if (recoilDirX !== 0) {
      t.bossRecoilX = Math.max(-1, Math.min(1, recoilDirX > 0 ? 0.95 : -0.95));
    } else {
      t.bossRecoilX = Math.random() < 0.5 ? 0.65 : -0.65;
    }

    if (isFinalAscensionBoss(t.bossKind)) {
      const prevPhase = t.bossPhase;
      const ratio = t.bossHp / Math.max(1, t.bossMaxHp);
      t.bossPhase = ratio <= 0.34 ? 3 : ratio <= 0.68 ? 2 : 1;
      if (t.bossPhase > prevPhase) {
        cb.onBossPhaseChange?.(t.bossKind, t.bossPhase);
      }
    }

    if (t.bossHp <= 0) {
      const finished = t.id;
      const bx = t.bossX;
      const bz = t.bossZ;
      t.bossKind = "none";
      t.active = false;
      this.hazards.length = 0;
      while (this.enemyProjectiles.length > 0) {
        this.releaseEnemyProjAt(this.enemyProjectiles.length - 1);
      }
      if (this.runKind === "secret_realm") {
        const clearedWave = this.secretWave;
        this.secretWave += 1;
        this.secretWaveKills = 0;
        this.secretWaveBossSpawned = false;
        this.targetEnemyLevel = Math.min(110, this.targetEnemyLevel + 2);
        cb.onSecretWaveBossKilled?.(bx, bz, clearedWave);
        cb.onNotice?.(`镇层妖王伏诛！迈入第 ${this.secretWave} 波（爆率/经验↑）`, 3.4);
      } else if (finished === "core_thunder") {
        cb.onBreakthrough("core", "金丹凝成 · 借雷入道", false);
      } else if (finished === "nascent_demon") {
        cb.onBreakthrough("nascent", "元婴出窍 · 心魔尽散", true);
      } else if (finished === "dragon_ascension") {
        cb.onVictory();
      }
    }
  }

  triggerStageForDebug(
    stage: "foundation" | "core" | "nascent" | "dragon",
    player: PlayerController,
    horde: HordeManager,
    paceMode: PaceMode = "standard"
  ): number {
    this.hazards.length = 0;
    while (this.enemyProjectiles.length > 0) {
      this.releaseEnemyProjAt(this.enemyProjectiles.length - 1);
    }
    const scale = getDurationScale(paceMode);
    if (stage === "foundation") {
      this.progressionElapsed = 180 * scale;
      this.startFoundationTide(player, horde);
      return 180;
    }
    if (stage === "core") {
      this.progressionElapsed = 420 * scale;
      this.startCoreThunder(player);
      return 420;
    }
    if (stage === "nascent") {
      this.progressionElapsed = 690 * scale;
      this.startNascentDemon(player, horde);
      return 690;
    }
    this.progressionElapsed = 840 * scale;
    this.startDragonAscension(player);
    return 840;
  }

  private startFoundationTide(player: PlayerController, horde: HordeManager): void {
    this.tribulation = {
      ...this.createIdleTribulation(),
      active: true,
      id: "foundation_tide",
      title: "筑基灵潮",
      subtitle: "墨潮四合，守心三十息以铸道基",
      bannerTimer: 3.4,
      progress: 0,
    };
    const hpM = 1.35 * this.getWorldHpMult() * this.getCalamityHpMult();
    const dmgM = 1.1 * this.getWorldDmgMult() * this.getCalamityDmgMult();
    const vanguard: MonsterKind =
      this.stageId === "bamboo"
        ? "bamboo_mantis"
        : this.stageId === "sword_tomb"
          ? "sword_wraith"
          : this.stageId === "frost_abyss"
            ? "frost_toad"
            : "wolf";
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const k: MonsterKind = i % 3 === 0 ? vanguard : i % 7 === 0 ? "ember_imp" : "wolf";
      horde.spawnMonster(k, player.x + Math.cos(a) * 18, player.z + Math.sin(a) * 18, hpM, dmgM);
    }
    horde.spawnMonster("shield_guard", player.x - 11, player.z - 11, 1.15 * this.getWorldHpMult() * this.getCalamityHpMult(), dmgM);
    horde.spawnMonster("elite_warden", player.x + 12, player.z - 12, 1.2 * this.getWorldHpMult() * this.getCalamityHpMult(), dmgM);
  }

  private startCoreThunder(player: PlayerController): void {
    const hp = Math.round(2800 * this.getWorldHpMult() * this.getCalamityHpMult());
    const corePos = this.clampToRealm(player.x, Math.max(-ARENA_RADIUS + 18, player.z - 13), 18);
    this.tribulation = {
      ...this.createIdleTribulation(),
      active: true,
      id: "core_thunder",
      title: "金丹九霄雷劫",
      subtitle: "借雷淬剑瞬满剑意 · 斩破心魔剑影",
      bannerTimer: 3.8,
      bossKind: "heart_sword",
      bossName: "心魔剑影",
      bossHp: hp,
      bossMaxHp: hp,
      bossX: corePos.x,
      bossZ: corePos.z,
      bossAttackTimer: 2.2,
      maxWaves: 9,
      waveCount: 0,
    };
    this.thunderWaveTimer = 0.8;
  }

  private startNascentDemon(player: PlayerController, horde: HordeManager): void {
    const hp = Math.round(5600 * this.getWorldHpMult() * this.getCalamityHpMult());
    const demonPos = this.clampToRealm(player.x + 10, player.z - 11, 18);
    this.tribulation = {
      ...this.createIdleTribulation(),
      active: true,
      id: "nascent_demon",
      title: "元婴心魔大劫",
      subtitle: "天地反墨 · 破除执念心魔主",
      bannerTimer: 3.8,
      bossKind: "inner_demon",
      bossName: "执念心魔主",
      bossHp: hp,
      bossMaxHp: hp,
      bossX: demonPos.x,
      bossZ: demonPos.z,
      bossAttackTimer: 2.0,
    };
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      horde.spawnMonster(
        "shadow_clone",
        player.x + Math.cos(a) * 12,
        player.z + Math.sin(a) * 12,
        1.5 * this.getWorldHpMult() * this.getCalamityHpMult(),
        1.2 * this.getWorldDmgMult() * this.getCalamityDmgMult()
      );
    }
  }

  private startDragonAscension(player: PlayerController, overrideBoss?: { kind: BossKind; name: string; title: string }): void {
    const def = getStageDef(this.stageId);
    const bossKind: BossKind = overrideBoss?.kind ?? def.bossKind;
    const bossName = overrideBoss?.name ?? def.bossName;
    const isWaveBoss = this.runKind === "secret_realm";
    const baseHp = isWaveBoss ? 2200 : this.runKind === "tribulation" ? 3100 : 2800;
    const title =
      overrideBoss?.title ??
      (isWaveBoss
        ? `秘境第 ${this.secretWave} 波 · ${bossName}`
        : `章节首领 · ${bossName}`);
    const subtitle = `${def.name} · ${def.mechanicName}`;

    const bossLvScale = 1 + Math.max(0, this.targetEnemyLevel - 1) * 0.035;
    const hp = Math.round(baseHp * bossLvScale * this.getWorldHpMult() * this.getCalamityHpMult());
    const bossPos = this.clampToRealm(player.x, Math.max(-ARENA_RADIUS + 18, player.z - 12), 18);
    this.bossActionCount = 0;
    this.bossSummoned = true;
    this.tribulation = {
      ...this.createIdleTribulation(),
      active: true,
      id: "dragon_ascension",
      title,
      subtitle,
      bannerTimer: 4.0,
      bossKind,
      bossName,
      bossHp: hp,
      bossMaxHp: hp,
      bossX: bossPos.x,
      bossZ: bossPos.z,
      bossPhase: 1,
      bossAttackTimer: 2.0,
    };
    this.thunderWaveTimer = 2.6;
  }

  startTribulationBoss(player: PlayerController): void {
    const nextIdx = Math.min(RPG_REALMS_DATA.length - 1, this.tribulationRealmIndex + 1);
    const nextRealm = RPG_REALMS_DATA[nextIdx];
    this.startDragonAscension(player, {
      kind: nextRealm.tribBoss,
      name: nextRealm.tribBossName,
      title: `渡劫天罚 · 冲击「${nextRealm.name}」`,
    });
  }

  summonChapterBoss(player: PlayerController, force = false): boolean {
    if (this.runKind !== "campaign") return false;
    if (this.tribulation.active && this.tribulation.bossKind !== "none") return false;
    if (!force && !this.bossReadyToSummon) return false;
    this.startDragonAscension(player);
    return true;
  }

  onMonsterKilledProgress(
    isElite: boolean,
    _x: number,
    _z: number,
    player: PlayerController,
    horde: HordeManager,
    cb: DirectorCallbacks
  ): void {
    const hasActiveBoss = this.tribulation.active && this.tribulation.bossKind !== "none";
    if (this.runKind === "campaign") {
      if (!this.bossSummoned) {
        this.chapterKills += isElite ? 4 : 1;
        if (!this.encounterSpawnedRpg && this.subjugationPct >= 0.45) {
          this.encounterSpawnedRpg = true;
          const a = Math.random() * Math.PI * 2;
          this.spawnEncounterShrine(player.x + Math.cos(a) * 16, player.z + Math.sin(a) * 16);
          cb.onNotice?.("仙缘显现 · 循罗盘金星得机缘赐福", 3.0);
        }
        if (this.subjugationPct >= 1 && !hasActiveBoss) {
          this.startDragonAscension(player);
          cb.onNotice?.(`讨伐满值 · ${this.tribulation.bossName}现身！`, 3.2);
        }
      }
    } else if (this.runKind === "secret_realm") {
      this.secretWaveKills += isElite ? 3 : 1;
      if (this.secretWaveKills > 0 && this.secretWaveKills % 45 === 0) {
        // Guaranteed Treasure Warden elite drop!
        const a = Math.random() * Math.PI * 2;
        const hpM = this.getWorldHpMult() * this.getCalamityHpMult() * 1.65;
        const dmgM = this.getWorldDmgMult() * this.getCalamityDmgMult();
        horde.spawnMonster("elite_warden", player.x + Math.cos(a) * 15, player.z + Math.sin(a) * 15, hpM, dmgM);
        cb.onNotice?.("秘境异动 · 藏宝妖统现身！", 2.4);
      }
      if (!hasActiveBoss && !this.secretWaveBossSpawned && this.secretWaveKills >= 110) {
        this.secretWaveBossSpawned = true;
        this.startDragonAscension(player);
        cb.onNotice?.(`第 ${this.secretWave} 波镇层妖王降临！`, 3.0);
      }
    }
  }

  update(
    dt: number,
    _wallElapsed: number,
    paceMode: PaceMode,
    player: PlayerController,
    horde: HordeManager,
    cb: DirectorCallbacks
  ): void {
    const t = this.tribulation;
    if (t.bannerTimer > 0) t.bannerTimer = Math.max(0, t.bannerTimer - dt);
    if (t.bossHitFlash > 0) t.bossHitFlash = Math.max(0, t.bossHitFlash - dt * 4.5);
    t.bossRecoilX *= Math.pow(0.01, dt);

    const hasActiveBoss = t.active && t.bossKind !== "none";
    if (!hasActiveBoss) {
      this.progressionElapsed += dt;
    }

    const norm = this.progressionElapsed / getDurationScale(paceMode);

    // Tribulation mode spawns the breakthrough boss immediately & drops borrow-thunder circles!
    if (this.runKind === "tribulation") {
      if (!this.bossSummoned) {
        this.startTribulationBoss(player);
      }
      this.thunderWaveTimer -= dt;
      if (this.thunderWaveTimer <= 0 && this.hazards.length < 4) {
        this.thunderWaveTimer = 4.2;
        const a = Math.random() * Math.PI * 2;
        const r = 6 + Math.random() * 8;
        const p = this.clampToRealm(player.x + Math.cos(a) * r, player.z + Math.sin(a) * r, 14);
        this.hazards.push({
          active: true,
          kind: "thunder_borrow",
          x: p.x,
          z: p.z,
          radius: 4.5,
          timer: 0,
          duration: 1.5,
          triggered: false,
          damage: 22 * this.getWorldDmgMult(),
          color: "#E8DFB8",
        });
      }
    }

    // Regular ambient horde spawning (tuned for brisk Campaign vs ultra-dense Secret Realm grinding!)
    const stageDef = getStageDef(this.stageId);
    const isSecret = this.runKind === "secret_realm";
    const secretDef = isSecret ? SECRET_REALMS_DATA[this.secretRealmId] : null;
    const cap = isSecret
      ? Math.min(620, 260 + this.secretWave * 45)
      : this.runKind === "tribulation"
        ? 42
        : 120 + Math.min(80, this.chapterKills);
    const baseRate = isSecret
      ? 10.5 * (secretDef?.spawnRateMult ?? 1.75)
      : this.runKind === "tribulation"
        ? 1.2
        : 6.2;
    const hpMult = this.getWorldHpMult() * this.getCalamityHpMult();
    const dmgMult = this.getWorldDmgMult() * this.getCalamityDmgMult();
    const spdMult = stageDef.enemySpeedMult * this.getCalamitySpeedMult();

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && horde.activeCount < cap) {
      this.spawnTimer = 1.0 / baseRate;
      const batch = isSecret ? 5 : this.runKind === "tribulation" ? 1 : 3;
      const progAge = isSecret ? 320 : Math.min(350, 90 + this.chapterKills * 4.5 + norm * 0.4);
      for (let i = 0; i < batch; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = 16 + Math.random() * 14;
        const sx = Math.max(-ARENA_RADIUS + 2, Math.min(ARENA_RADIUS - 2, player.x + Math.cos(a) * dist));
        const sz = Math.max(-ARENA_RADIUS + 2, Math.min(ARENA_RADIUS - 2, player.z + Math.sin(a) * dist));
        const roll = Math.random();
        let kind: MonsterKind = "crow";
        if (roll >= 0.985) {
          kind = "elite_warden";
        } else if (roll >= 0.958) {
          kind = "banner_monk";
        } else if (progAge >= 120 && roll >= 0.958 - stageDef.golemBias) {
          kind = "golem";
        } else if (this.stageId === "bamboo") {
          if (roll < 0.28) kind = "bamboo_mantis";
          else if (roll >= 0.28 && roll < 0.37) kind = "ink_archer";
          else if (roll >= 0.37 && roll < 0.45) kind = "ember_imp";
          else if (roll >= 0.45 && roll < 0.52) kind = "lunge_wolf";
          else if (roll >= 0.68) kind = "wolf";
        } else if (this.stageId === "sword_tomb") {
          if (roll < 0.28) kind = "sword_wraith";
          else if (roll >= 0.28 && roll < 0.39) kind = "ember_imp";
          else if (roll >= 0.39 && roll < 0.49) kind = "shield_guard";
          else if (roll >= 0.49 && roll < 0.56) kind = "lunge_wolf";
          else if (roll >= 0.64) kind = "wolf";
        } else if (this.stageId === "frost_abyss") {
          if (roll < 0.24) kind = "frost_toad";
          else if (roll >= 0.24 && roll < 0.33) kind = "ink_archer";
          else if (roll >= 0.33 && roll < 0.43) kind = "shield_guard";
          else if (roll >= 0.43 && roll < 0.50) kind = "lunge_wolf";
          else if (roll >= 0.60) kind = "wolf";
        } else {
          if (roll < 0.11) kind = "ink_archer";
          else if (roll >= 0.11 && roll < 0.20) kind = "shield_guard";
          else if (roll >= 0.20 && roll < 0.27) kind = "ember_imp";
          else if (roll >= 0.27 && roll < 0.34) kind = "lunge_wolf";
          else if (roll >= 0.54) kind = "wolf";
        }

        const isHeavy =
          kind === "golem" ||
          kind === "shield_guard" ||
          kind === "elite_warden" ||
          kind === "banner_monk";
        const idx = horde.spawnMonster(kind, sx, sz, hpMult * (isHeavy ? stageDef.heavyHpMult : 1), dmgMult);
        if (idx >= 0 && spdMult !== 1) {
          horde.monsters[idx].speed *= spdMult;
        }
      }
    }

    // 3b. Update interactive Stage Zones (incl. Encounter Shrine!)
    player.inTaijiSpring = false;
    player.inBloodFountain = false;
    player.inStarNexus = false;
    player.chaosLawBonus = false;
    player.onCrossCauseway =
      this.stageId === "star_altar" && (Math.abs(player.x) < 5.0 || Math.abs(player.z) < 5.0);
    this.zoneSpawnTimer -= dt;
    if (this.zoneSpawnTimer <= 0 && (this.stageId === "terrace" || this.stageId === "frost_abyss")) {
      this.zoneSpawnTimer = 14.0;
      const nonShrineCount = this.zones.filter((z) => z.kind !== "encounter_shrine").length;
      if (nonShrineCount < 6) {
        const a = Math.random() * Math.PI * 2;
        const r = 12 + Math.random() * 22;
        const zp = this.clampToRealm(player.x + Math.cos(a) * r, player.z + Math.sin(a) * r, 18);
        this.zones.push({
          id: this.nextZoneId++,
          kind: this.stageId === "terrace" ? "taiji_spring" : "frost_lotus",
          x: zp.x,
          z: zp.z,
          vx: 0,
          vz: 0,
          radius: this.stageId === "terrace" ? 4.2 : 4.8,
          charge: 0,
          cooldown: 0,
          life: 30,
          maxLife: 30,
          color: stageDef.accentColor,
        });
      }
    }

    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zObj = this.zones[i];
      if (zObj.cooldown > 0) zObj.cooldown = Math.max(0, zObj.cooldown - dt);
      if (zObj.life < 9000) {
        zObj.life -= dt;
        if (zObj.life <= 0) {
          this.zones.splice(i, 1);
          continue;
        }
      }
      const distPlayer = Math.hypot(player.x - zObj.x, player.z - zObj.z);
      if (zObj.kind === "encounter_shrine") {
        if (distPlayer <= zObj.radius) {
          this.zones.splice(i, 1);
          cb.onEncounterOpen?.();
          continue;
        }
      } else if (zObj.kind === "taiji_spring") {
        if (distPlayer <= zObj.radius) player.inTaijiSpring = true;
      } else if (zObj.kind === "blood_fountain") {
        if (distPlayer <= zObj.radius) player.inBloodFountain = true;
      } else if (zObj.kind === "lava_geyser") {
        if (distPlayer <= zObj.radius + 2.0) player.lavaBuffTimer = Math.max(player.lavaBuffTimer, 4.5);
        zObj.charge = Math.min(1, zObj.charge + dt / 6.0);
        if (zObj.charge >= 1) {
          zObj.charge = 0;
          cb.onZoneBlast?.("lava", zObj.x, zObj.z);
        }
      } else if (zObj.kind === "abyss_obelisk") {
        if (zObj.cooldown <= 0 && distPlayer <= zObj.radius && player.state === "meditating") {
          zObj.charge = Math.min(1, zObj.charge + dt / 0.7);
          if (zObj.charge >= 1) {
            zObj.charge = 0;
            zObj.cooldown = 6.5;
            player.swordIntent = Math.min(1, player.swordIntent + 0.35);
            cb.onZoneBlast?.("abyss", zObj.x, zObj.z);
            cb.onNotice?.("镇魔净化 · 紫雷荡渊", 1.7);
          }
        } else if (zObj.charge > 0) {
          zObj.charge = Math.max(0, zObj.charge - dt * 0.75);
        }
      } else if (zObj.kind === "celestial_lotus") {
        if (distPlayer <= zObj.radius) {
          player.heal(2.5 * dt);
          zObj.charge = Math.min(1, zObj.charge + dt / 2.2);
          if (zObj.charge >= 1) {
            zObj.charge = 0;
            cb.onZoneBlast?.("lotus", zObj.x, zObj.z);
          }
        } else if (zObj.charge > 0) {
          zObj.charge = Math.max(0, zObj.charge - dt * 0.5);
        }
      } else if (zObj.kind === "cloud_conduit") {
        if (zObj.cooldown <= 0 && distPlayer <= zObj.radius && (player.state === "dashing" || player.state === "cleaving")) {
          zObj.cooldown = 4.5;
          player.dashCooldown = 0;
          player.windBuffTimer = Math.max(player.windBuffTimer, 2.5);
          cb.onZoneBlast?.("cloud", zObj.x, zObj.z);
          cb.onNotice?.("凌霄仙风 · 剑随云起", 1.5);
        }
      } else if (zObj.kind === "star_nexus") {
        if (distPlayer <= zObj.radius) {
          player.inStarNexus = true;
          zObj.charge = Math.min(1, zObj.charge + dt / 1.8);
          if (zObj.charge >= 1) {
            zObj.charge = 0;
            cb.onZoneBlast?.("star", zObj.x, zObj.z);
          }
        }
      } else if (zObj.kind === "thunder_pillar") {
        if (zObj.cooldown <= 0 && distPlayer <= zObj.radius + 1.2 && distPlayer >= zObj.radius * 0.45) {
          zObj.cooldown = 6.0;
          player.swordIntent = Math.min(1, player.swordIntent + 0.5);
          cb.onNotice?.("天罚借雷 · 剑意半盈", 1.5);
        }
        zObj.charge = Math.min(1, zObj.charge + dt / 7.0);
        if (zObj.charge >= 1) {
          zObj.charge = 0;
          cb.onZoneBlast?.("thunder", zObj.x, zObj.z);
        }
      } else if (zObj.kind === "chaos_eye") {
        if (distPlayer <= zObj.radius) {
          player.chaosLawBonus = true;
          if (zObj.cooldown <= 0 && player.state === "meditating") {
            zObj.charge = Math.min(1, zObj.charge + dt / 0.8);
            if (zObj.charge >= 1) {
              zObj.charge = 0;
              zObj.cooldown = 5.5;
              cb.onZoneBlast?.("chaos", zObj.x, zObj.z);
              cb.onNotice?.("鸿蒙造化 · 阴阳逆转", 1.8);
            }
          }
        } else if (zObj.charge > 0) {
          zObj.charge = Math.max(0, zObj.charge - dt * 0.6);
        }
      } else if (zObj.kind === "bamboo_vortex") {
        zObj.x += zObj.vx * dt;
        zObj.z += zObj.vz * dt;
        if (Math.hypot(zObj.x, zObj.z) > 116) {
          const ang = Math.atan2(-zObj.z, -zObj.x) + (Math.random() - 0.5) * 0.6;
          zObj.vx = Math.cos(ang) * 2.8;
          zObj.vz = Math.sin(ang) * 2.8;
        }
        if (distPlayer <= zObj.radius && player.windBuffTimer < 0.8) {
          player.windBuffTimer = 3.5;
          cb.onNotice?.("竹风乘虚 · 移速与身法骤增", 1.6);
        }
      } else if (zObj.kind === "frost_lotus") {
        if (Math.random() < dt * 3.5) {
          const near = horde.grid.queryRadius(zObj.x, zObj.z, zObj.radius, this.queryBuf);
          for (let k = 0; k < near.length; k++) {
            const m = horde.monsters[near[k]];
            if (m && m.active && m.dissolve === 0) {
              m.slowFactor = Math.max(m.slowFactor, 0.25);
              m.slowTimer = Math.max(m.slowTimer, 0.7);
            }
          }
        }
        if (zObj.cooldown <= 0 && distPlayer <= zObj.radius && player.state === "meditating") {
          zObj.charge = Math.min(1, zObj.charge + dt / 0.8);
          if (zObj.charge >= 1) {
            zObj.charge = 0;
            zObj.cooldown = 6.5;
            cb.onFrostBurst?.(zObj.x, zObj.z);
            cb.onNotice?.("寒魄破冰 · 霜封八方", 1.8);
          }
        } else if (zObj.charge > 0) {
          zObj.charge = Math.max(0, zObj.charge - dt * 0.8);
        }
      }
    }

    // 4. Thunder waves during core tribulation & primordial_dragon phase 3
    if (
      t.active &&
      (t.id === "core_thunder" || (t.bossKind === "primordial_dragon" && t.bossPhase >= 3))
    ) {
      this.thunderWaveTimer -= dt;
      if (this.thunderWaveTimer <= 0) {
        this.thunderWaveTimer = t.id === "core_thunder" ? 2.6 : 3.2;
        if (t.id === "core_thunder" && t.waveCount < t.maxWaves) t.waveCount += 1;
        const strikes = t.bossKind === "primordial_dragon" ? 4 : 3;
        for (let s = 0; s < strikes; s++) {
          const nearPlayer = s === 0;
          const rad = nearPlayer ? 4.4 : 3.8;
          const tx = nearPlayer
            ? player.x + (Math.random() - 0.5) * 6.5
            : player.x + (Math.random() - 0.5) * 18;
          const tz = nearPlayer
            ? player.z + (Math.random() - 0.5) * 6.5
            : player.z + (Math.random() - 0.5) * 18;
          this.hazards.push({
            active: true,
            kind: "thunder_borrow",
            x: tx,
            z: tz,
            radius: rad,
            timer: 0,
            duration: 1.4,
            triggered: false,
            damage: 24 * this.getWorldDmgMult() * this.getCalamityDmgMult(),
            color: "#5D5288",
          });
        }
      }
    }

    // 5. Boss AI & keep-out clearing aura for all 4 final ascension bosses
    if (t.active && isFinalAscensionBoss(t.bossKind)) {
      const nearBoss = horde.grid.queryRadius(t.bossX, t.bossZ, 10.2, this.queryBuf);
      for (let k = 0; k < nearBoss.length; k++) {
        const m = horde.monsters[nearBoss[k]];
        if (!m || !m.active || m.dissolve > 0) continue;
        const bx = m.x - t.bossX;
        const bz = m.z - t.bossZ;
        const bd = Math.hypot(bx, bz) || 0.1;
        if (bd < 9.8) {
          m.x = t.bossX + (bx / bd) * 9.8;
          m.z = t.bossZ + (bz / bd) * 9.8;
        }
      }
    }

    if (t.active && t.bossKind !== "none") {
      const dx = player.x - t.bossX;
      const dz = player.z - t.bossZ;
      const dist = Math.hypot(dx, dz) || 1;
      const dmgM = this.getWorldDmgMult() * this.getCalamityDmgMult();
      const speed = isFinalAscensionBoss(t.bossKind)
        ? 2.4 + t.bossPhase * 0.55
        : t.bossKind === "inner_demon"
          ? 3.5
          : 3.1;
      if (dist > 7.5) {
        t.bossX += (dx / dist) * speed * dt;
        t.bossZ += (dz / dist) * speed * dt;
      } else {
        t.bossX += (-dz / dist) * speed * 0.65 * dt;
        t.bossZ += (dx / dist) * speed * 0.65 * dt;
      }

      t.bossAttackTimer -= dt;
      if (t.bossAttackTimer <= 0) {
        const aim = Math.atan2(dz, dx);
        this.bossActionCount += 1;

        if (t.bossKind === "heart_sword") {
          t.bossAttackTimer = 2.6;
          this.fireEnemyFan(t.bossX, t.bossZ, aim, 5, 0.25, 11.5, 16 * dmgM, "#7F65D8");
        } else if (t.bossKind === "inner_demon") {
          t.bossAttackTimer = 2.3;
          this.fireEnemyFan(t.bossX, t.bossZ, aim, 7, 0.22, 12.0, 20 * dmgM, "#D6D8DC");
        } else if (t.bossKind === "bamboo_spirit") {
          t.bossAttackTimer = t.bossPhase === 3 ? 1.75 : 2.25;
          if (this.bossActionCount % 2 === 0) {
            // Agile wind-step reposition
            const ang = aim + (Math.random() < 0.5 ? 1.3 : -1.3);
            const bp = this.clampToRealm(player.x + Math.cos(ang) * 12, player.z + Math.sin(ang) * 12, 18);
            t.bossX = bp.x;
            t.bossZ = bp.z;
          }
          this.fireEnemyFan(t.bossX, t.bossZ, aim, 12, Math.PI / 6, 10.6, 18 * dmgM, "#3B8B6C");
        } else if (t.bossKind === "sword_colossus") {
          t.bossAttackTimer = t.bossPhase === 3 ? 1.9 : 2.4;
          // 3 linear sword-quake slams + recharge nearby sword steles!
          for (let s = 1; s <= 3; s++) {
            this.hazards.push({
              active: true,
              kind: "boss_breath",
              x: t.bossX + Math.cos(aim) * (s * 4.5),
              z: t.bossZ + Math.sin(aim) * (s * 4.5),
              radius: 3.6,
              timer: 0,
              duration: 1.05 + s * 0.16,
              triggered: false,
              damage: 24 * dmgM,
              color: "#B36A34",
            });
          }
          for (const zObj of this.zones) {
            if (zObj.kind === "sword_stele" && zObj.cooldown <= 0) {
              zObj.charge = Math.min(1, zObj.charge + 0.25);
            }
          }
          this.fireEnemyFan(t.bossX, t.bossZ, aim, 8, Math.PI / 4, 11.2, 20 * dmgM, "#D19352");
        } else if (t.bossKind === "frost_serpent") {
          t.bossAttackTimer = t.bossPhase === 3 ? 1.85 : 2.35;
          this.fireEnemyFan(t.bossX, t.bossZ, aim, 9, 0.2, 11.0, 19 * dmgM, "#76B7DC");
          this.hazards.push({
            active: true,
            kind: "boss_breath",
            x: player.x,
            z: player.z,
            radius: 5.0,
            timer: 0,
            duration: 1.35,
            triggered: false,
            damage: 24 * dmgM,
            color: "#4F8CB8",
          });
          if (t.bossPhase >= 2 && this.zones.filter((z) => z.kind === "frost_lotus").length < 6) {
            const lp = this.clampToRealm(
              player.x + (Math.random() - 0.5) * 18,
              player.z + (Math.random() - 0.5) * 18,
              18
            );
            this.zones.push({
              id: this.nextZoneId++,
              kind: "frost_lotus",
              x: lp.x,
              z: lp.z,
              vx: 0,
              vz: 0,
              radius: 4.8,
              charge: 0,
              cooldown: 0,
              life: 30,
              maxLife: 30,
              color: "#426E8C",
            });
          }
        } else if (t.bossKind === "primordial_dragon") {
          t.bossAttackTimer = t.bossPhase === 3 ? 1.85 : 2.35;
          if (t.bossPhase === 1) {
            this.hazards.push({
              active: true,
              kind: "boss_breath",
              x: player.x + (Math.random() - 0.5) * 4,
              z: player.z + (Math.random() - 0.5) * 4,
              radius: 5.5,
              timer: 0,
              duration: 1.35,
              triggered: false,
              damage: 26 * dmgM,
              color: "#5B4B8A",
            });
            this.fireEnemyFan(t.bossX, t.bossZ, aim, 6, 0.24, 12.5, 18 * dmgM, "#8A76D0");
          } else {
            this.fireEnemyFan(t.bossX, t.bossZ, aim, 10, 0.62, 11.5, 22 * dmgM, "#B83B2A");
            if (Math.random() < 0.5) {
              horde.spawnMonster("wolf", t.bossX + 4, t.bossZ, 2.2 * this.getWorldHpMult() * this.getCalamityHpMult(), 1.3 * dmgM);
              horde.spawnMonster("wolf", t.bossX - 4, t.bossZ, 2.2 * this.getWorldHpMult() * this.getCalamityHpMult(), 1.3 * dmgM);
            }
          }
        } else {
          // Bespoke attack patterns for Demon / Immortal / Divine bosses
          t.bossAttackTimer = t.bossPhase === 3 ? 1.75 : 2.25;
          const isFire = t.bossKind === "flame_dragon" || t.bossKind === "blood_asura";
          const isAstral = t.bossKind === "astral_dragon" || t.bossKind === "chaos_progenitor" || t.bossKind === "thunder_deity";
          const projCol =
            t.bossKind === "flame_dragon" ? "#FF6E2B"
            : t.bossKind === "blood_asura" ? "#DF2D44"
            : t.bossKind === "abyss_lord" ? "#A774FF"
            : t.bossKind === "lotus_immortal" ? "#66E0C8"
            : t.bossKind === "celestial_general" ? "#F0C156"
            : t.bossKind === "astral_dragon" ? "#8EC4FF"
            : t.bossKind === "thunder_deity" ? "#CC9AFF"
            : t.bossKind === "chaos_progenitor" ? "#F5D77A"
            : "#8A76D0";
          const fanCount = isAstral ? 12 : t.bossPhase >= 2 ? 10 : 7;
          if (t.bossPhase === 1 || isAstral) {
            this.hazards.push({
              active: true,
              kind: "boss_breath",
              x: player.x + (Math.random() - 0.5) * 4,
              z: player.z + (Math.random() - 0.5) * 4,
              radius: 5.5,
              timer: 0,
              duration: 1.32,
              triggered: false,
              damage: (isAstral ? 28 : 26) * dmgM,
              color: projCol,
            });
          }
          this.fireEnemyFan(t.bossX, t.bossZ, aim, fanCount, isAstral ? Math.PI / 6 : 0.36, 11.8, (isFire ? 21 : 19) * dmgM, projCol);
          if (t.bossPhase >= 2 && Math.random() < 0.45) {
            horde.spawnMonster("wolf", t.bossX + 4, t.bossZ, 2.2 * this.getWorldHpMult() * this.getCalamityHpMult(), 1.3 * dmgM);
            horde.spawnMonster("wolf", t.bossX - 4, t.bossZ, 2.2 * this.getWorldHpMult() * this.getCalamityHpMult(), 1.3 * dmgM);
          }
        }
      }
    }

    // 6. Tick hazard circles
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer += dt;

      if (!h.triggered && h.timer >= h.duration) {
        h.triggered = true;
        if (h.kind === "thunder_borrow") {
          cb.onThunderStrike(h.x, h.z);
          const near = horde.grid.queryRadius(h.x, h.z, h.radius, this.queryBuf);
          for (let k = 0; k < near.length; k++) {
            horde.damageMonster(near[k], 460, "thunder", 0, 0, cb.onKill, true, "realm_zone");
          }
          const dp = Math.hypot(player.x - h.x, player.z - h.z);
          if (dp <= h.radius) {
            if (dp >= h.radius * 0.68) {
              cb.onBorrowThunder();
            } else {
              cb.onPlayerHit(h.damage);
              if (player.hp > 0) cb.onBorrowThunder();
            }
          }
          h.kind = "thunder_scorch";
          h.timer = 0;
          h.duration = 2.0;
          continue;
        } else if (h.kind === "boss_breath") {
          cb.onThunderStrike(h.x, h.z);
          if (Math.hypot(player.x - h.x, player.z - h.z) <= h.radius) {
            cb.onPlayerHit(h.damage);
          }
          h.timer = h.duration - 0.25;
        }
      }

      if (h.kind === "thunder_scorch") {
        if (Math.hypot(player.x - h.x, player.z - h.z) <= h.radius) {
          cb.onBorrowThunder();
          h.timer = h.duration;
        }
      }

      if (h.triggered && h.timer >= h.duration) {
        this.hazards.splice(i, 1);
      }
    }

    // 7. Tick pooled enemy projectiles
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) {
        this.releaseEnemyProjAt(i);
        continue;
      }
      if (Math.hypot(p.x - player.x, p.z - player.z) <= p.radius + 0.55) {
        cb.onPlayerHit(p.damage);
        this.releaseEnemyProjAt(i);
      }
    }
  }

  private fireEnemyFan(
    x: number,
    z: number,
    aim: number,
    count: number,
    spreadStep: number,
    speed: number,
    damage: number,
    color: string
  ): void {
    for (let k = 0; k < count; k++) {
      const a = aim + (k - (count - 1) * 0.5) * spreadStep;
      this.acquireEnemyProj(x, z, Math.cos(a) * speed, Math.sin(a) * speed, 0.65, 3.4, damage, a, color, true);
    }
  }
}
