import type * as THREE from "three";
import { PentatonicSynth } from "../audio/PentatonicSynth";
import { DivineArtsSystem } from "../combat/DivineArtsSystem";
import { HordeManager } from "../combat/HordeManager";
import type { KillCallbackPayload } from "../combat/HordeManager";
import { LootAndTreasureSystem } from "../combat/LootAndTreasureSystem";
import type { LootCallbacks } from "../combat/LootAndTreasureSystem";
import { PlayerController } from "../combat/PlayerController";
import { RealmDirector, isFinalAscensionBoss } from "../combat/RealmDirector";
import {
  ARTS_DATA,
  computeCultivationBonuses,
  ENCOUNTER_CHOICES,
  FUSION_RECIPES,
  getMeridianDef,
  getRelicDef,
  getRootDef,
  IMMORTAL_FORM_NAMES,
  SCHOOL_META,
} from "../data/artsData";
import {
  ARENA_RADIUS,
  getRealmAtTime,
  getTargetDuration,
  xpNeededForLevel,
} from "../data/realmsData";
import {
  computeRpgFormTier,
  computeRpgPlayerStats,
  DIFFICULTIES_DATA,
  EQUIP_RARITY_META,
  EQUIP_SLOT_META,
  generateEquipmentDrop,
  getChapterByStage,
  getSecretTierDef,
  RPG_REALMS_DATA,
  rpgXpForLevel,
  SECRET_REALMS_DATA,
  TREASURES_DATA,
} from "../data/rpgData";
import { clampPointToStage, getArenaRadiusAtAngle, getStageDef } from "../data/stagesData";
import { generateVerdictPoem } from "../data/verdictPoems";
import {
  CAMERA_PITCH_PRESETS,
  getQuestById,
  MAIN_QUESTS,
  SECRET_REALM_THEMES,
  TOWN_NPCS,
  TOWN_PORTAL_POS,
  TOWN_RADIUS,
} from "../data/worldContentData";
import { DynamicLightPool } from "../render/DynamicLightPool";
import { EntityRenderer } from "../render/EntityRenderer";
import type { EntityTexturePack } from "../render/EntityRenderer";
import { EnvironmentRenderer } from "../render/EnvironmentRenderer";
import { QUALITY_PRESET_META, SceneManager } from "../render/SceneManager";
import { VfxRenderer } from "../render/VfxRenderer";
import type { VfxTexturePack } from "../render/VfxRenderer";
import { WorldPropsRenderer } from "../render/WorldPropsRenderer";
import { FloatingCombatText } from "../ui/FloatingCombatText";
import { WorldMapSystem } from "../world/WorldMapSystem";
import type {
  ActiveDialogueHud,
  ArtId,
  AutoSalvageRarity,
  CameraPitchMode,
  CavePanelTab,
  DamageSourceId,
  DebugGameState,
  DifficultyId,
  EncounterChoice,
  EquipSlot,
  FusionId,
  GameMode,
  HudSnapshot,
  ImmortalFormTier,
  MeridianId,
  NpcId,
  PaceMode,
  QualityPreset,
  QuestTrackerHud,
  RealmId,
  RelicId,
  RootId,
  RunCombatMetrics,
  RunKind,
  SchoolId,
  SecretRealmId,
  SkillDamageEntry,
  StageId,
  TreasureId,
  UpgradeChoice,
  VerdictRecord,
  WorldLabelItem,
} from "../types";
import { SaveSystem } from "./SaveSystem";

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
}

export interface EngineTexturePack extends EntityTexturePack, VfxTexturePack {
  pine: THREE.Texture;
  bamboo: THREE.Texture;
  swords: THREE.Texture;
  frost: THREE.Texture;
  lava_spire: THREE.Texture;
  bone_banner: THREE.Texture;
  demon_monolith: THREE.Texture;
  lotus_pavilion: THREE.Texture;
  jade_palace: THREE.Texture;
  star_pillar: THREE.Texture;
  thunder_halberd: THREE.Texture;
  chaos_sword: THREE.Texture;
}

export class GameEngine {
  readonly save = new SaveSystem();
  readonly synth: PentatonicSynth;
  readonly player = new PlayerController();
  readonly horde = new HordeManager();
  readonly arts = new DivineArtsSystem();
  readonly director = new RealmDirector();
  readonly loot = new LootAndTreasureSystem();
  readonly worldMap = new WorldMapSystem();

  readonly sceneMgr: SceneManager;
  readonly lightPool = new DynamicLightPool();
  readonly combatText = new FloatingCombatText();
  readonly env: EnvironmentRenderer;
  readonly entities: EntityRenderer;
  readonly vfx: VfxRenderer;
  readonly worldProps: WorldPropsRenderer;

  mode: GameMode = "town";
  townPanelOpen = false;
  activeDialogueNpc: NpcId | null = null;
  fullMapOpen = false;
  onTownTabChange?: (tab: CavePanelTab) => void;
  elapsed = 0; // Syncs with director.progressionElapsed (freezes while Boss alive)
  wallElapsed = 0; // Actual survival clock
  xp = 0;
  level = 1;
  xpNeeded = xpNeededForLevel(1);
  hitstopTimer = 0;
  hitstopCooldown = 0;
  ascended = false;
  noticeText = "";
  noticeTimer = 0;
  choices: UpgradeChoice[] = [];
  encounterChoices: EncounterChoice[] = [];
  latestVerdict: VerdictRecord | null = null;
  pendingBiasLevelup = false;
  rerollsLeft = 0;
  maxRerolls = 0;
  revivesLeft = 0;

  touchMoveX = 0;
  touchMoveZ = 0;

  private rafId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private ambientElapsed = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private keys = new Set<string>();
  private dashQueued = false;
  private mouseActive = false;
  private mouseNdcX = 0;
  private mouseNdcY = 0;
  private cleanupListeners: Array<() => void> = [];
  private damageStats = new Map<DamageSourceId, { damage: number; kills: number }>();
  private counterHits = 0;
  private elitesKilled = 0;
  private levelUpBurstTimer = 0;
  private levelUpBurstMax = 1.3;
  private preModalFormTier: ImmortalFormTier = 0;
  private runLevelsGained = 0;
  private notifiedRealmCap = false;
  private currentLifeOnKill = 0;
  private breakableTickAccum = 0;
  private lastRpgCombatPower = 0;
  private lastRpgAtk = 0;
  private lastRpgDef = 0;
  private lastRpgCritRate = 0.06;
  private lastRpgXpMult = 1.0;
  private lastRpgLootLuck = 0;
  private lastRpgCdCut = 0;

  constructor(
    canvas: HTMLCanvasElement,
    textures: EngineTexturePack,
    callbacks: EngineCallbacks
  ) {
    this.onHudUpdate = callbacks.onHudUpdate;
    this.synth = new PentatonicSynth(this.save.snapshot.muted);
    this.sceneMgr = new SceneManager(canvas);
    this.sceneMgr.setQualityPreset(this.save.snapshot.qualityPreset ?? "balanced");
    this.sceneMgr.setPitchMode(this.save.snapshot.cameraPitchMode ?? "scroll");
    this.sceneMgr.setZoom(this.save.snapshot.cameraZoom ?? 1.0);

    const sceneryMap = {
      pine: textures.pine,
      bamboo: textures.bamboo,
      swords: textures.swords,
      frost: textures.frost,
      lava_spire: textures.lava_spire,
      bone_banner: textures.bone_banner,
      demon_monolith: textures.demon_monolith,
      lotus_pavilion: textures.lotus_pavilion,
      jade_palace: textures.jade_palace,
      star_pillar: textures.star_pillar,
      thunder_halberd: textures.thunder_halberd,
      chaos_sword: textures.chaos_sword,
    };

    this.env = new EnvironmentRenderer(
      this.sceneMgr.scene,
      sceneryMap,
      this.lightPool.positions,
      this.lightPool.colors
    );
    this.entities = new EntityRenderer(
      this.sceneMgr.scene,
      textures,
      this.lightPool.positions,
      this.lightPool.colors
    );
    this.vfx = new VfxRenderer(this.sceneMgr.scene, {
      ancientSword: textures.ancientSword,
      brushSlash: textures.brushSlash,
    });
    this.worldProps = new WorldPropsRenderer(
      this.sceneMgr.scene,
      sceneryMap,
      textures.immortalTiers ?? [textures.immortal]
    );

    // Connect 3D obstacle collision & platform height smoothing to player and monsters
    this.player.obstacleResolver = (x, z, r) => this.worldMap.resolveCollision(x, z, r);
    this.player.heightGetter = (x, z) => this.worldMap.getTerrainHeight(x, z);
    this.player.platformChecker = (x, z) => this.worldMap.isOnWalkablePlatform(x, z);
    this.horde.obstacleResolver = (x, z, r) => this.worldMap.resolveCollision(x, z, r);

    // Wire combat hit audio, counter-hit feedback, calligraphic damage popups & archer enemy shots
    this.horde.onHitFeedback = (school, isHeavy, isCounter) => {
      this.synth.registerHit(school, isHeavy || isCounter);
      if (isCounter) {
        this.synth.playArmorBreak();
        this.triggerHitstop(0.032, false);
        this.showNotice("破招重击！", 1.1);
      }
    };
    this.horde.onDamageRecorded = (source, dealt, killed, isCounter) => {
      if (this.mode === "menu" || this.mode === "town") return;
      this.recordDamageStat(source, dealt, killed);
      if (isCounter) this.counterHits += 1;
    };
    this.horde.onCombatPopup = (x, y, z, amount, school, isHeavy, isCounter, tag) => {
      if (this.mode !== "playing") return;
      this.combatText.spawn(x, y, z, amount, school, isHeavy, isCounter, false, tag);
    };
    this.horde.onEnemyShoot = (x, z, angle, speed, damage, color) => {
      this.director.shootEnemyOrb(x, z, angle, speed, damage, color);
    };

    const root = this.save.snapshot.selectedRoot;
    const initStage = getStageDef(this.save.snapshot.selectedStage);
    this.env.setStage(initStage);
    this.player.stageRimStyle = initStage.rimStyle;
    this.player.stageSpeedBonus = initStage.moveSpeedBonus;
    this.horde.stageRimStyle = initStage.rimStyle;
    this.synth.setStageMode(initStage.id);
    this.player.reset(root, Math.max(1, this.save.snapshot.rootLevels[root]), this.applyCultivationSnapshot());
    const initRpg = computeRpgPlayerStats(this.save.snapshot);
    this.player.maxHp = initRpg.maxHp;
    this.player.hp = initRpg.maxHp;
    this.level = this.save.snapshot.playerLevel;
    this.xp = this.save.snapshot.playerXp;
    this.xpNeeded = rpgXpForLevel(this.level);
    this.arts.codexMasteryCount = this.save.snapshot.unlockedFusions.length;
    this.arts.reset(this.save.snapshot.selectedMainArt);
    this.arts.applyRpgLoadout(this.save.snapshot);
    this.syncPlayerForm(0, true);
    this.bindEvents(canvas);
    this.enterTown(false);
  }

  private applyCultivationSnapshot() {
    const snap = this.save.snapshot;
    const bonus = computeCultivationBonuses(snap.meridianLevels);
    const rpg = computeRpgPlayerStats(snap);
    const diff = DIFFICULTIES_DATA[snap.difficulty];

    this.player.cultivation = bonus;
    this.player.armorMitigation = rpg.armorMitigation;
    this.player.extraRegenPerSec = rpg.passiveRegen + diff.extraRegen;
    this.player.extraMoveSpeedBonus = rpg.moveSpeedBonus;
    this.player.extraMagnetMult = rpg.magnetMult;
    this.player.extraIntentBonus = rpg.intentRateBonus;

    this.arts.cultivationDmgBonus = bonus.damageBonus;
    this.arts.cultivationCdCut = rpg.cdCut;
    this.arts.cultivationXpBonus = bonus.xpBonus;
    this.arts.rpgPowerMult = rpg.powerMult;
    this.arts.rpgSchoolBonus = rpg.schoolDmgBonus;
    this.arts.rpgExtraOrbitSwords = rpg.extraOrbitSwords;
    this.arts.rpgDoubleCleave = rpg.doubleCleave;

    this.horde.critRate = rpg.critRate;
    this.horde.critMult = rpg.critMult;
    this.horde.schoolDmgMult = {
      sword: 1 + rpg.schoolDmgBonus.sword,
      array: 1 + rpg.schoolDmgBonus.array,
      thunder: 1 + rpg.schoolDmgBonus.thunder,
      fire: 1 + rpg.schoolDmgBonus.fire,
    };

    this.currentLifeOnKill = rpg.lifeOnKill;
    this.lastRpgCombatPower = rpg.combatPower;
    this.lastRpgAtk = rpg.atk;
    this.lastRpgDef = rpg.def;
    this.lastRpgCritRate = rpg.critRate;
    this.lastRpgXpMult = rpg.xpMult;
    this.lastRpgLootLuck = rpg.lootLuck;
    this.lastRpgCdCut = rpg.cdCut;

    if (this.player.maxHp < rpg.maxHp && this.mode === "playing") {
      this.player.applyMaxHpBonus(rpg.maxHp);
    }
    return bonus;
  }

  private syncPlayerForm(dt: number, instant = false): boolean {
    const snap = this.save.snapshot;
    const tier = computeRpgFormTier(snap.rpgRealmIndex, snap.playerLevel);
    const name = IMMORTAL_FORM_NAMES[tier];
    const isMenu = this.mode === "menu" || this.mode === "town";
    const prevTier = this.player.formTier;
    this.player.formTier = tier;
    this.player.formName = name;
    const primarySchool = isMenu
      ? ARTS_DATA[snap.selectedMainArt].school
      : this.arts.getPrimarySchool();
    this.player.schoolAuraHex = SCHOOL_META[primarySchool].color;
    if (instant) {
      this.player.formTierSmooth = tier;
    } else {
      const k = Math.min(1, dt * 4.5);
      this.player.formTierSmooth += (tier - this.player.formTierSmooth) * k;
      if (Math.abs(tier - this.player.formTierSmooth) < 0.005) {
        this.player.formTierSmooth = tier;
      }
    }
    return tier > prevTier;
  }

  private triggerAscensionVfx(major: boolean, announceFormName?: string): void {
    const dur = major ? 2.1 : 1.3;
    this.levelUpBurstMax = dur;
    this.levelUpBurstTimer = Math.max(this.levelUpBurstTimer, dur);
    this.player.levelUpBurst = 1.0;
    this.sceneMgr.triggerShockwave(this.player.x, this.player.z, major ? 0.044 : 0.026);
    this.arts.spawnBloomLotus(
      major ? 3 : 2,
      this.player.x,
      this.player.y + 0.16,
      this.player.z,
      major ? 7.8 : 5.4,
      major ? 1.05 : 0.72,
      major ? "#F0CA58" : this.player.schoolAuraHex,
      major ? 1.25 : 0.9
    );
    if (major) {
      this.sceneMgr.triggerThunderFlash(0.26);
    }
    if (announceFormName) {
      this.showNotice(`法相蜕变 · 「${announceFormName}」`, 3.2);
    }
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    const onKeyDown = (e: KeyboardEvent) => {
      this.synth.unlock();
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (e.code === "Escape" && !e.repeat) {
        if (this.activeDialogueNpc) {
          this.closeDialogue();
          return;
        }
        if (this.fullMapOpen) {
          this.toggleFullMap(false);
          return;
        }
        if (this.townPanelOpen) {
          this.closeTownPanel();
          return;
        }
        if (this.mode === "playing" || this.mode === "paused") {
          this.togglePause();
        }
        return;
      }

      if (e.code === "Tab" && !e.repeat) {
        if ((this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc) || this.mode === "playing") {
          this.toggleFullMap();
        }
        return;
      }

      if (e.code === "KeyV" && !e.repeat) {
        if ((this.mode === "town" && !this.townPanelOpen) || this.mode === "playing" || this.mode === "paused") {
          this.cycleCameraPitch();
        }
        return;
      }

      if (e.code === "KeyC" && !e.repeat) {
        if ((this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc) || this.mode === "playing") {
          this.toggleSwordFlight();
        }
        return;
      }

      if (e.code === "KeyF" && !e.repeat) {
        if ((this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen) || (this.mode === "playing" && !this.fullMapOpen)) {
          this.interactNearest();
        }
        return;
      }

      if (e.code === "Space" && (this.mode === "playing" || (this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen))) {
        this.dashQueued = true;
      } else if ((e.code === "KeyE" || e.code === "Digit1") && !e.repeat && this.mode === "playing") {
        this.castTreasure(0);
      } else if ((e.code === "KeyQ" || e.code === "Digit2") && !e.repeat && this.mode === "playing") {
        this.castTreasure(1);
      } else if (e.code === "KeyB" && !e.repeat && this.mode === "playing") {
        this.summonChapterBoss();
      } else if (e.code === "KeyG" && !e.repeat && this.mode === "playing") {
        this.extractRun();
      } else if (e.code === "KeyM" && !e.repeat) {
        this.toggleMute();
      } else if (e.code === "KeyP" && !e.repeat && (this.mode === "playing" || this.mode === "paused")) {
        this.togglePause();
      } else if (this.mode === "levelup" || this.mode === "encounter") {
        if (e.code === "Digit1") this.selectChoice(0);
        if (e.code === "Digit2") this.selectChoice(1);
        if (e.code === "Digit3") this.selectChoice(2);
        if (e.code === "KeyR" && !e.repeat && this.mode === "levelup") {
          this.rerollChoices();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const updateMouseNdc = (clientX: number, clientY: number) => {
      this.mouseNdcX = (clientX / window.innerWidth) * 2 - 1;
      this.mouseNdcY = -(clientY / window.innerHeight) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      this.synth.unlock();
      if (e.pointerType === "touch" || e.button !== 0) return;
      const canTownWalk = this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen;
      if (this.mode === "playing" || canTownWalk) {
        updateMouseNdc(e.clientX, e.clientY);
        if (canTownWalk) {
          const hit = this.sceneMgr.screenToGround(this.mouseNdcX, this.mouseNdcY);
          if (hit) {
            for (const npc of TOWN_NPCS) {
              if (Math.hypot(hit.x - npc.x, hit.z - npc.z) < 3.0 && Math.hypot(this.player.x - npc.x, this.player.z - npc.z) < 9.5) {
                this.interactNpc(npc.id);
                return;
              }
            }
            if (Math.hypot(hit.x - TOWN_PORTAL_POS.x, hit.z - TOWN_PORTAL_POS.z) < 5.5 && Math.hypot(this.player.x - TOWN_PORTAL_POS.x, this.player.z - TOWN_PORTAL_POS.z) < 10.5) {
              this.openTownPanel("campaign");
              return;
            }
          }
        }
        this.mouseActive = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (this.mouseActive) updateMouseNdc(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      this.mouseActive = false;
    };
    const onWheel = (e: WheelEvent) => {
      const canZoom =
        (this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen) ||
        (this.mode === "playing" && !this.fullMapOpen);
      if (!canZoom) return;
      e.preventDefault();
      this.adjustCameraZoom(e.deltaY > 0 ? 0.08 : -0.08);
    };
    const onBlur = () => {
      this.keys.clear();
      this.mouseActive = false;
      this.dashQueued = false;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
    };
    const onVisibility = () => {
      if (document.hidden) onBlur();
      this.synth.setBackgrounded(document.hidden);
    };
    const onResize = () => {
      this.sceneMgr.resize(window.innerWidth, window.innerHeight);
      this.combatText.resize(window.innerWidth, window.innerHeight);
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("resize", onResize);

    this.cleanupListeners.push(
      () => canvas.removeEventListener("pointerdown", onPointerDown),
      () => canvas.removeEventListener("wheel", onWheel),
      () => window.removeEventListener("pointermove", onPointerMove),
      () => window.removeEventListener("pointerup", onPointerUp),
      () => window.removeEventListener("blur", onBlur),
      () => document.removeEventListener("visibilitychange", onVisibility),
      () => window.removeEventListener("keydown", onKeyDown),
      () => window.removeEventListener("keyup", onKeyUp),
      () => window.removeEventListener("resize", onResize)
    );
  }

  queueDash(): void {
    this.synth.unlock();
    if (this.mode === "playing" || (this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen)) {
      this.dashQueued = true;
    }
  }

  private triggerHitstop(duration: number, bypassCooldown = false): void {
    if (!bypassCooldown && this.hitstopCooldown > 0) return;
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
    this.hitstopCooldown = 0.16;
  }

  start(): void {
    this.sceneMgr.precompile();
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.fpsFrames += 1;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsTimer);
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }
      // Ignore the first frame after a tab switch / long stall so it can't trigger a downscale
      if (rawDt < 0.25) this.sceneMgr.noteFrameTime(rawDt);

      this.step(dt);
      this.renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
  }

  dispose(): void {
    this.stop();
    for (const fn of this.cleanupListeners) fn();
    this.cleanupListeners.length = 0;
    this.synth.dispose();
    this.sceneMgr.dispose();
  }

  startNewRun(): void {
    if (this.save.snapshot.runMode === "secret_realm") {
      this.startSecretRealmRun(this.save.snapshot.selectedSecretRealm);
    } else {
      this.startCampaignRun(this.save.snapshot.selectedStage);
    }
  }

  startCampaignRun(stageId?: StageId): void {
    const target = stageId ?? this.save.snapshot.selectedStage;
    if (this.save.snapshot.unlockedStages.includes(target)) {
      this.save.selectStage(target);
    }
    this.save.setRunMode("campaign");
    const chosen = this.save.snapshot.selectedStage;
    const ch = getChapterByStage(chosen);
    this.launchExpedition("campaign", chosen, ch.recLevel);
  }

  startSecretRealmRun(secretId?: SecretRealmId): void {
    const sid = secretId ?? this.save.snapshot.selectedSecretRealm;
    this.save.selectSecretRealm(sid);
    const sDef = SECRET_REALMS_DATA[sid];
    const tierDef = getSecretTierDef(this.save.snapshot.secretRealmTier);
    this.launchExpedition("secret_realm", sDef.biomeStage, tierDef.monsterLevel, sid);
  }

  startTribulationRun(): boolean {
    const curIdx = this.save.snapshot.rpgRealmIndex;
    if (curIdx >= RPG_REALMS_DATA.length - 1) return false;
    const nextRealm = RPG_REALMS_DATA[curIdx + 1];
    this.launchExpedition("tribulation", nextRealm.tribStage, Math.max(1, nextRealm.levelCap - 2), undefined, curIdx);
    return true;
  }

  startNextChapter(): void {
    const nextId = this.latestVerdict?.nextStageId;
    if (nextId && this.save.snapshot.unlockedStages.includes(nextId)) {
      this.startCampaignRun(nextId);
    } else {
      this.startNewRun();
    }
  }

  private launchExpedition(
    runKind: RunKind,
    stageId: StageId,
    targetEnemyLevel: number,
    secretRealmId?: SecretRealmId,
    tribulationRealmIndex?: number
  ): void {
    this.synth.unlock();
    const snap = this.save.snapshot;
    const root = snap.selectedRoot;
    const rootLv = Math.max(1, snap.rootLevels[root]);
    const stageDef = getStageDef(stageId);
    const relic = snap.selectedRelic;

    this.env.setStage(stageDef);
    this.synth.setStageMode(stageDef.id);
    this.worldMap.buildExpedition(stageDef.id, runKind, secretRealmId);
    const srTheme = runKind === "secret_realm" && secretRealmId ? SECRET_REALM_THEMES[secretRealmId] : null;
    this.env.applySecretTheme(srTheme);
    this.worldProps.syncWorld(this.worldMap, stageDef, srTheme);
    this.env.syncSceneryWithMap(this.worldMap);

    const cult = this.applyCultivationSnapshot();
    const rpg = computeRpgPlayerStats(snap);
    this.player.inTown = false;
    this.player.reset(root, rootLv, cult);
    this.player.y = this.worldMap.getTerrainHeight(this.player.x, this.player.z);
    this.player.maxHp = rpg.maxHp;
    this.player.hp = rpg.maxHp;
    this.rerollsLeft = cult.rerollsPerRun;
    this.maxRerolls = cult.rerollsPerRun;
    this.revivesLeft = cult.revivesPerRun;
    this.player.stageRimStyle = srTheme?.rimStyle ?? stageDef.rimStyle;
    this.player.stageSpeedBonus = stageDef.moveSpeedBonus;
    this.horde.stageRimStyle = srTheme?.rimStyle ?? stageDef.rimStyle;
    this.horde.reset();
    this.loot.reset();

    this.arts.codexMasteryCount = snap.unlockedFusions.length;
    this.arts.cleaveRangeMult = relic === "jade_cleave" ? 1.18 : 1.0;
    this.arts.thunderRelicCdCut = relic === "jade_thunder" ? 0.1 : 0;
    this.arts.reset(snap.selectedMainArt);
    this.arts.applyRpgLoadout(snap);
    // Re-sync after applyRpgLoadout so orbiters include extraOrbitSwords
    this.applyCultivationSnapshot();

    this.director.reset(stageDef.id, snap.calamityLevel, relic === "jade_fortune", {
      runKind,
      difficulty: snap.difficulty,
      targetEnemyLevel,
      secretRealmId,
      chapterAlreadyCleared: runKind === "campaign" && snap.clearedChapters.includes(stageId),
      tribulationRealmIndex,
    });
    this.env.clearInkMap();
    this.combatText.clear(true);
    this.sceneMgr.setMonoInvert(0);
    this.sceneMgr.snapCamera(this.player.x, this.player.y, this.player.z);

    this.mode = "playing";
    this.townPanelOpen = false;
    this.activeDialogueNpc = null;
    this.fullMapOpen = false;
    this.elapsed = 0;
    this.wallElapsed = 0;
    this.level = snap.playerLevel;
    this.xp = snap.playerXp;
    this.xpNeeded = rpgXpForLevel(this.level);
    this.runLevelsGained = 0;
    this.notifiedRealmCap = false;
    this.hitstopTimer = 0;
    this.hitstopCooldown = 0;
    this.ascended = false;
    this.choices = [];
    this.encounterChoices = [];
    this.latestVerdict = null;
    this.pendingBiasLevelup = false;
    this.dashQueued = false;
    this.mouseActive = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.keys.clear();
    this.damageStats.clear();
    this.counterHits = 0;
    this.elitesKilled = 0;
    this.levelUpBurstTimer = 0;
    this.preModalFormTier = this.player.formTier;
    this.syncPlayerForm(0, true);

    const diffDef = DIFFICULTIES_DATA[snap.difficulty];
    if (runKind === "secret_realm" && secretRealmId) {
      const sDef = SECRET_REALMS_DATA[secretRealmId];
      this.showNotice(`试炼秘境 · ${sDef.name}（第${snap.secretRealmTier}层 · ${diffDef.short}）`, 3.2);
    } else if (runKind === "tribulation") {
      const nextR = RPG_REALMS_DATA[Math.min(RPG_REALMS_DATA.length - 1, (tribulationRealmIndex ?? 0) + 1)];
      this.showNotice(`渡劫破境 · 斩破「${nextR.tribBossName}」晋升「${nextR.name}」`, 3.6);
    } else {
      const ch = getChapterByStage(stageId);
      this.showNotice(`${ch.title} · ${stageDef.name}（${diffDef.short}）`, 3.2);
    }

    if (runKind !== "tribulation") {
      const mults = this.director.getEnemyMultipliers();
      const ringCount = runKind === "secret_realm" ? 14 : 8;
      for (let i = 0; i < ringCount; i++) {
        const a = (i / ringCount) * Math.PI * 2;
        this.horde.spawnMonster(
          "crow",
          Math.cos(a) * 14,
          Math.sin(a) * 14,
          0.9 * mults.hpMult,
          0.85 * mults.dmgMult
        );
      }
    }
    this.pushHud();
  }

  castTreasure(slotIdx: 0 | 1): boolean {
    if (this.mode !== "playing") return false;
    const ok = this.loot.castTreasure(
      slotIdx,
      this.save.snapshot,
      this.player,
      this.horde,
      this.arts,
      this.director,
      this.buildCombatCb(),
      this.buildLootCb(),
      this.sceneMgr,
      this.synth
    );
    if (ok) this.pushHud();
    return ok;
  }

  summonChapterBoss(force = false): boolean {
    if (this.mode !== "playing") return false;
    const ok = this.director.summonChapterBoss(this.player, force);
    if (ok) {
      this.synth.playBreakthrough();
      this.showNotice(`讨伐钟鸣 · ${this.director.tribulation.bossName}降临！`, 2.8);
      this.pushHud();
    }
    return ok;
  }

  extractRun(): void {
    if (this.mode !== "playing" && this.mode !== "paused") return;
    this.loot.vacuumAll(this.save.snapshot, this.buildLootCb());
    if (this.director.runKind === "secret_realm") {
      this.save.recordSecretWave(this.director.secretRealmId, this.director.secretWave);
    }
    this.synth.playBreakthrough();
    this.finishRun("victory");
  }

  private buildLootCb(): LootCallbacks {
    return {
      onEquipCollected: (item, autoSalvaged, stones, iron) => {
        if (autoSalvaged) {
          this.save.addCurrency("stones", stones);
          this.save.addCurrency("iron", iron);
        } else {
          this.save.addEquipmentToBag(item);
          this.showNotice(`拾得 ${EQUIP_RARITY_META[item.rarity].name} · ${item.name}`, 2.0);
          this.synth.playPickup();
        }
      },
      onTomeCollected: (artId, _already, _stones) => {
        const res = this.save.learnOrUnlockArt(artId, true);
        this.showNotice(
          res.isNew ? `领悟秘籍 · 《${ARTS_DATA[artId].name}》！` : `重复秘籍 · 化灵石 +45`,
          2.6
        );
        this.synth.playBreakthrough();
      },
      onTreasureCollected: (tid) => {
        const res = this.save.unlockOrStarUpTreasure(tid, true);
        this.showNotice(
          res.isNew ? `获本命法宝 · 「${TREASURES_DATA[tid].name}」！` : `法宝同源 · 凝灵粹 +${res.essenceGained}`,
          3.0
        );
        this.synth.playBreakthrough();
      },
      onCurrencyCollected: (kind, amount) => {
        this.save.addCurrency(kind, amount);
        this.synth.playPickup();
      },
      onNotice: (txt, dur) => this.showNotice(txt, dur),
    };
  }

  returnToMenu(): void {
    this.enterTown(false);
  }

  enterTown(openPanel = false, tab?: CavePanelTab): void {
    this.mode = "town";
    this.townPanelOpen = openPanel;
    this.activeDialogueNpc = null;
    this.fullMapOpen = false;
    this.levelUpBurstTimer = 0;
    this.player.levelUpBurst = 0;
    this.player.inTown = true;
    this.player.swordIntent = 0;
    this.player.meditateProgress = 0;
    this.player.stillTimer = 0;
    this.player.dashTimer = 0;
    this.player.state = "idle";
    this.player.x = 0;
    this.player.z = 9.5;
    this.player.facingX = 0;
    this.player.facingZ = -1;
    this.player.facingSign = 1;
    this.keys.clear();
    this.mouseActive = false;
    this.dashQueued = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;

    this.horde.reset();
    this.loot.reset();
    this.director.zones.length = 0;
    this.director.tribulation.active = false;
    this.director.tribulation.bossKind = "none";

    this.worldMap.buildTown();
    this.player.y = this.worldMap.getTerrainHeight(this.player.x, this.player.z);
    this.env.setTownAtmosphere(true);
    this.worldProps.syncWorld(this.worldMap, getStageDef("terrace"), null);
    this.env.syncSceneryWithMap(this.worldMap);
    this.synth.setStageMode("terrace");
    this.combatText.clear(true);
    this.sceneMgr.setMonoInvert(0);
    this.sceneMgr.snapCamera(this.player.x, this.player.y, this.player.z);

    const rpg = computeRpgPlayerStats(this.save.snapshot);
    this.player.maxHp = rpg.maxHp;
    this.player.hp = rpg.maxHp;
    this.level = this.save.snapshot.playerLevel;
    this.xp = this.save.snapshot.playerXp;
    this.xpNeeded = rpgXpForLevel(this.level);

    this.applyCultivationSnapshot();
    this.syncPlayerForm(0, true);
    if (tab) this.onTownTabChange?.(tab);
    this.pushHud();
  }

  openTownPanel(tab?: CavePanelTab): void {
    if (this.mode !== "town") {
      this.enterTown(true, tab);
      return;
    }
    this.townPanelOpen = true;
    this.activeDialogueNpc = null;
    this.fullMapOpen = false;
    if (tab) this.onTownTabChange?.(tab);
    this.pushHud();
  }

  closeTownPanel(): void {
    this.townPanelOpen = false;
    this.pushHud();
  }

  cycleCameraPitch(): CameraPitchMode {
    const next = this.sceneMgr.cyclePitchMode();
    this.save.setCameraPitchMode(next);
    const preset = CAMERA_PITCH_PRESETS[next];
    this.showNotice(`视角切换 · ${preset.label} (${preset.degLabel})`, 1.9);
    this.pushHud();
    return next;
  }

  setCameraPitch(mode: CameraPitchMode): void {
    this.sceneMgr.setPitchMode(mode);
    this.save.setCameraPitchMode(mode);
    const preset = CAMERA_PITCH_PRESETS[mode];
    this.showNotice(`视角切换 · ${preset.label} (${preset.degLabel})`, 1.9);
    this.pushHud();
  }

  cycleQualityPreset(): QualityPreset {
    const next = this.sceneMgr.cycleQualityPreset();
    this.save.setQualityPreset(next);
    const meta = QUALITY_PRESET_META[next];
    this.showNotice(`画质切换 · ${meta.label}`, 1.9);
    this.pushHud();
    return next;
  }

  setQualityPreset(preset: QualityPreset): void {
    this.sceneMgr.setQualityPreset(preset);
    this.save.setQualityPreset(preset);
    const meta = QUALITY_PRESET_META[preset];
    this.showNotice(`画质切换 · ${meta.label}`, 1.9);
    this.pushHud();
  }

  adjustCameraZoom(delta: number): number {
    const z = this.sceneMgr.adjustZoom(delta);
    this.save.setCameraZoom(z);
    this.pushHud();
    return z;
  }

  setCameraZoom(zoom: number): number {
    const z = this.sceneMgr.setZoom(zoom);
    this.save.setCameraZoom(z);
    this.pushHud();
    return z;
  }

  toggleFullMap(force?: boolean): void {
    if (this.mode !== "town" && this.mode !== "playing") return;
    if (this.townPanelOpen || this.activeDialogueNpc) return;
    this.fullMapOpen = force !== undefined ? force : !this.fullMapOpen;
    this.pushHud();
  }

  interactNpc(id: NpcId): void {
    this.activeDialogueNpc = id;
    this.fullMapOpen = false;
    this.townPanelOpen = false;
    this.save.recordQuestEvent("talk_npc", 1);
    this.synth.playPickup();
    this.pushHud();
  }

  closeDialogue(): void {
    this.activeDialogueNpc = null;
    this.pushHud();
  }

  claimActiveQuest(): boolean {
    const res = this.save.claimActiveQuestReward();
    if (!res.ok) return false;
    this.applyCultivationSnapshot();
    this.synth.playBreakthrough();
    this.triggerAscensionVfx(false);
    this.showNotice(
      res.nextQuestTitle
        ? `主线完成 · ${res.rewardText} · 新任务：${res.nextQuestTitle}`
        : `主线圆满 · ${res.rewardText}`,
      4.2
    );
    this.pushHud();
    return true;
  }

  goToQuestTarget(): void {
    const q = getQuestById(this.save.snapshot.activeQuestId ?? null);
    if (!q) return;
    this.activeDialogueNpc = null;
    this.fullMapOpen = false;
    if (q.targetMode === "town") {
      this.openTownPanel("equipment");
    } else if (q.targetMode === "secret_realm" && q.targetSecretRealm) {
      this.startSecretRealmRun(q.targetSecretRealm);
    } else if (q.targetMode === "campaign" && q.targetStage) {
      if (this.save.snapshot.unlockedStages.includes(q.targetStage)) {
        this.startCampaignRun(q.targetStage);
      } else {
        this.openTownPanel("campaign");
      }
    }
  }

  toggleSwordFlight(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.player.swordFlight;
    this.player.swordFlight = next;
    this.synth.playPickup();
    this.showNotice(next ? "御剑疾行 · 乘风掠海 (C 关闭)" : "敛剑落地 · 恢复步履", 1.8);
    this.pushHud();
    return next;
  }

  exploreCave(caveId: string): boolean {
    const res = this.worldMap.exploreCaveById(caveId);
    if (!res) return false;
    const { cave, firstTime } = res;
    this.synth.playBreakthrough();
    this.sceneMgr.triggerShockwave(cave.x, cave.z, 0.036);
    this.player.heal(this.player.maxHp);
    if (firstTime) {
      if (this.worldMap.isTown) {
        this.save.addCurrency("stones", 120);
        this.save.addCurrency("iron", 20);
        this.save.addCurrency("pills", 1);
        this.showNotice(`探入${cave.name} · 获祖师遗泽：灵石+120 · 玄铁+20 · 破境丹+1`, 3.8);
      } else if (cave.rewardKind === "treasure_hoard") {
        const lv = Math.max(this.director.targetEnemyLevel, this.save.snapshot.playerLevel);
        const diffBonus = DIFFICULTIES_DATA[this.director.difficulty].rarityBonus;
        for (let i = 0; i < 2; i++) {
          const it = generateEquipmentDrop(lv + 1, diffBonus + 0.55, { guaranteedMin: i === 0 ? "immortal" : "epic" });
          const meta = EQUIP_RARITY_META[it.rarity];
          this.loot.spawnGroundLoot({
            x: cave.x + (i === 0 ? -2.2 : 2.2),
            z: cave.z + 3.2,
            kind: "equip",
            rarity: it.rarity,
            label: `【${meta.name}】${it.name}`,
            colorHex: meta.color,
            equipItem: it,
          });
        }
        this.save.addCurrency("stones", 220);
        this.save.addCurrency("iron", 36);
        this.showNotice(`开启${cave.name}秘藏 · 仙品光柱破洞而出！`, 3.8);
      } else if (cave.rewardKind === "ancient_sword_tomb") {
        this.player.grantFullIntent();
        this.arts.runDamageBonus += 0.16;
        this.save.addCurrency("stones", 180);
        this.save.addCurrency("pills", 1);
        this.showNotice(`参悟${cave.name}残剑 · 伤害永久+16% · 破境丹+1！`, 3.8);
      } else {
        this.save.addCurrency("stones", 160);
        this.save.addCurrency("iron", 28);
        this.save.addCurrency("pills", 1);
        this.showNotice(`沐浴${cave.name}灵泉 · 道心回满 · 灵石+160 · 破境丹+1`, 3.6);
      }
      this.save.recordQuestEvent("open_chests", 1);
    } else {
      this.showNotice(`重访${cave.name} · 洞天灵气涤荡身心，道心已回满`, 2.6);
    }
    this.pushHud();
    return true;
  }

  teleportToMapPoint(x: number, z: number, label: string): boolean {
    if (this.mode !== "town" && this.mode !== "playing") return false;
    const tx = x;
    const tz = z + 4.5;
    const safe = this.worldMap.resolveCollision(tx, tz, 0.8);
    if (this.worldMap.isTown) {
      const maxR = TOWN_RADIUS - 3.0;
      const r = Math.hypot(safe.x, safe.z);
      this.player.x = r > maxR ? safe.x * (maxR / r) : safe.x;
      this.player.z = r > maxR ? safe.z * (maxR / r) : safe.z;
    } else {
      const onPier = this.worldMap.isOnWalkablePlatform(safe.x, safe.z);
      const clamped = clampPointToStage(safe.x, safe.z, this.player.stageRimStyle, 3.0, true, onPier);
      this.player.x = clamped.x;
      this.player.z = clamped.z;
    }
    this.player.y = this.worldMap.getTerrainHeight(this.player.x, this.player.z) + (this.player.swordFlight ? 0.65 : 0);
    this.fullMapOpen = false;
    this.worldMap.updateRegion(this.player.x, this.player.z);
    this.sceneMgr.snapCamera(this.player.x, this.player.y, this.player.z);
    this.sceneMgr.triggerShockwave(this.player.x, this.player.z, 0.028);
    this.synth.playIntentFull();
    this.showNotice(`神行缩地 · 抵达「${label}」`, 2.2);
    this.pushHud();
    return true;
  }

  interactNearest(): void {
    const bossActive = this.director.tribulation.active && this.director.tribulation.bossKind !== "none";
    const target = this.worldMap.findNearestInteractable(
      this.player.x,
      this.player.z,
      bossActive,
      this.director.bossReadyToSummon
    );
    if (!target) return;
    if (target.kind === "cave") {
      this.exploreCave(target.id);
    } else if (target.kind === "npc") {
      this.interactNpc(target.id as NpcId);
    } else if (target.kind === "portal") {
      this.openTownPanel("campaign");
    } else if (target.kind === "chest") {
      this.openChest(target.id);
    } else if (target.kind === "boss_altar") {
      if (this.director.bossReadyToSummon) {
        this.summonChapterBoss(false);
      } else {
        this.showNotice("古钟余韵未满，先清扫更多妖潮！", 2.0);
      }
    }
  }

  openChest(id: string): boolean {
    const chest = this.worldMap.openChestById(id);
    if (!chest) return false;
    this.synth.playBreakthrough();
    this.sceneMgr.triggerShockwave(chest.x, chest.z, 0.032);
    const lv = Math.max(this.director.targetEnemyLevel, this.save.snapshot.playerLevel);
    const diffBonus = DIFFICULTIES_DATA[this.director.difficulty].rarityBonus;
    const minRarity = chest.tier === "jade" ? "immortal" : chest.tier === "gilt" ? "epic" : "treasure";
    const dropCount = chest.tier === "jade" ? 2 : 1;

    for (let i = 0; i < dropCount; i++) {
      const it = generateEquipmentDrop(lv + (chest.tier === "jade" ? 1 : 0), diffBonus + 0.35, {
        guaranteedMin: minRarity,
      });
      const meta = EQUIP_RARITY_META[it.rarity];
      const ang = i * 2.2 + 0.5;
      this.loot.spawnGroundLoot({
        x: chest.x + Math.cos(ang) * 1.9,
        z: chest.z + Math.sin(ang) * 1.9,
        kind: "equip",
        rarity: it.rarity,
        label: `【${meta.name}】${it.name}`,
        colorHex: meta.color,
        equipItem: it,
      });
    }
    this.loot.spawnGroundLoot({
      x: chest.x - 1.4,
      z: chest.z + 1.2,
      kind: "stones",
      rarity: "spirit",
      label: `灵石 ×${chest.tier === "jade" ? 160 : chest.tier === "gilt" ? 110 : 75}`,
      colorHex: "#55C4B8",
      amount: chest.tier === "jade" ? 160 : chest.tier === "gilt" ? 110 : 75,
    });
    this.save.addCurrency("iron", chest.tier === "jade" ? 28 : chest.tier === "gilt" ? 18 : 12);
    const becameReady = this.save.recordQuestEvent("open_chests", 1);
    this.showNotice(
      becameReady
        ? `开启${chest.name}！主线目标已达成，可回镇领奖！`
        : `开启${chest.name} · 灵光冲天！`,
      3.0
    );
    this.pushHud();
    return true;
  }

  smashBreakablesInRadius(x: number, z: number, radius: number): number {
    const hit = this.worldMap.hitBreakablesInRadius(x, z, radius);
    if (hit.length === 0) return 0;
    for (const b of hit) {
      this.horde.spawnDirectionalBurst(b.x, b.y + 0.7, b.z, 0, -1, 5, 0.85, 0.72, 0.42, 6.4, 0.25, true);
      this.save.addCurrency("stones", 18);
      this.horde.spawnOrb(b.x, b.z, 0, 18);
    }
    this.synth.playPickup();
    const becameReady = this.save.recordQuestEvent("break_props", hit.length);
    if (becameReady) {
      this.showNotice("主线目标已达成！回云深仙镇找玄机长老领奖", 3.4);
    } else if (this.worldMap.breakablesBroken <= 3 || this.worldMap.breakablesBroken % 4 === 0) {
      this.showNotice(`击碎灵瓮 ×${hit.length} · 灵石 +${18 * hit.length} · 回春丹`, 1.8);
    }
    return hit.length;
  }

  private formatQuestRewards(qId: string): string {
    const q = getQuestById(qId);
    if (!q) return "";
    const r = q.rewards;
    const parts = [`灵石+${r.stones}`, `玄铁+${r.iron}`, `破境丹+${r.pills}`, `悟道点+${r.dao}`];
    if (r.essence) parts.push(`灵粹+${r.essence}`);
    if (r.equipRarity) parts.push(`${EQUIP_RARITY_META[r.equipRarity].name}装备`);
    return parts.join(" · ");
  }

  private buildQuestTracker(): QuestTrackerHud | null {
    const q = getQuestById(this.save.snapshot.activeQuestId ?? null);
    if (!q) return null;
    const objs = q.objectives.map((o) => {
      const cur = this.save.getQuestObjectiveProgress(o);
      return { label: o.label, current: cur, target: o.target, done: cur >= o.target };
    });
    return {
      questId: q.id,
      index: q.index,
      title: q.title,
      summary: q.summary,
      ready: objs.every((o) => o.done),
      objectives: objs,
      targetMode: q.targetMode,
      targetStage: q.targetStage,
      targetSecretRealm: q.targetSecretRealm,
      completedCount: this.save.snapshot.completedQuests?.length ?? 0,
      totalQuests: MAIN_QUESTS.length,
    };
  }

  private buildDialogueHud(): ActiveDialogueHud | null {
    if (!this.activeDialogueNpc) return null;
    const npc = TOWN_NPCS.find((n) => n.id === this.activeDialogueNpc);
    if (!npc) return null;
    if (npc.id === "elder_xuanji") {
      const q = getQuestById(this.save.snapshot.activeQuestId ?? null);
      if (q) {
        const objs = q.objectives.map((o) => {
          const cur = this.save.getQuestObjectiveProgress(o);
          return { label: o.label, current: cur, target: o.target, done: cur >= o.target };
        });
        const ready = objs.every((o) => o.done);
        return {
          npcId: npc.id,
          npcName: npc.name,
          npcTitle: npc.title,
          npcColor: npc.color,
          lines: ready ? q.completeDialogue : q.introDialogue,
          questSection: {
            title: `第${q.index}环 · ${q.title}`,
            ready,
            objectives: objs,
            rewardText: this.formatQuestRewards(q.id),
            targetMode: q.targetMode,
            targetStage: q.targetStage,
            targetSecretRealm: q.targetSecretRealm,
          },
        };
      }
      return {
        npcId: npc.id,
        npcName: npc.name,
        npcTitle: npc.title,
        npcColor: npc.color,
        lines: ["你已圆满达成全部十二环封神主线！往后仍可前往太虚神界与无尽秘境问道巅峰。"],
      };
    }
    return {
      npcId: npc.id,
      npcName: npc.name,
      npcTitle: npc.title,
      npcColor: npc.color,
      lines: npc.greeting,
      caveTab: npc.caveTab,
      actionLabel: npc.actionLabel,
    };
  }

  private buildTownWorldLabels(nearbyId: string | null): WorldLabelItem[] {
    const hasQuest = Boolean(getQuestById(this.save.snapshot.activeQuestId ?? null));
    const questReady = this.save.isActiveQuestReady();
    const labels: WorldLabelItem[] = [];
    for (const n of TOWN_NPCS) {
      if (Math.hypot(this.player.x - n.x, this.player.z - n.z) > 88) continue;
      const baseY = this.worldMap.getTerrainHeight(n.x, n.z);
      const badge: "!" | "?" | "F" | undefined =
        n.id === "elder_xuanji" && hasQuest
          ? questReady
            ? "?"
            : "!"
          : nearbyId === n.id
            ? "F"
            : undefined;
      labels.push({
        x: n.x,
        y: baseY + 3.85,
        z: n.z,
        text: n.name,
        subText: n.title,
        color: n.color,
        badge,
        prominent: nearbyId === n.id || (n.id === "elder_xuanji" && questReady),
      });
    }
    if (this.worldMap.portalPos) {
      const p = this.worldMap.portalPos;
      if (Math.hypot(this.player.x - p.x, this.player.z - p.z) <= 88) {
        labels.push({
          x: p.x,
          y: this.worldMap.getTerrainHeight(p.x, p.z) + 4.4,
          z: p.z,
          text: "山门传送阵",
          subText: "主线征途 / 试炼秘境",
          color: "#43BCB6",
          badge: nearbyId === "town_portal" ? "F" : undefined,
          prominent: nearbyId === "town_portal",
        });
      }
    }
    for (const cave of this.worldMap.caves) {
      if (Math.hypot(this.player.x - cave.x, this.player.z - cave.z) > 62) continue;
      labels.push({
        x: cave.x,
        y: cave.y + 7.2,
        z: cave.z,
        text: cave.name,
        subText: cave.explored ? "已探秘" : "秘洞 · 按F",
        color: cave.color,
        badge: nearbyId === cave.id ? "F" : undefined,
        prominent: nearbyId === cave.id || !cave.explored,
      });
    }
    return labels;
  }

  private buildCombatWorldLabels(nearbyId: string | null, bossActive: boolean): WorldLabelItem[] {
    const labels: WorldLabelItem[] = [];
    for (const c of this.worldMap.chests) {
      if (c.opened) continue;
      if (Math.hypot(this.player.x - c.x, this.player.z - c.z) > 48) continue;
      labels.push({
        x: c.x,
        y: c.y + 2.2,
        z: c.z,
        text: c.name,
        color: c.color,
        badge: nearbyId === c.id ? "F" : undefined,
        prominent: nearbyId === c.id,
      });
    }
    for (const cave of this.worldMap.caves) {
      if (Math.hypot(this.player.x - cave.x, this.player.z - cave.z) > 68) continue;
      labels.push({
        x: cave.x,
        y: cave.y + 7.2,
        z: cave.z,
        text: cave.name,
        subText: cave.explored ? "已探秘" : "秘洞 · 按F",
        color: cave.color,
        badge: nearbyId === cave.id ? "F" : undefined,
        prominent: nearbyId === cave.id || !cave.explored,
      });
    }
    if (this.worldMap.bossAltarPos && !bossActive) {
      const bp = this.worldMap.bossAltarPos;
      if (Math.hypot(this.player.x - bp.x, this.player.z - bp.z) <= 58) {
        labels.push({
          x: bp.x,
          y: this.worldMap.getTerrainHeight(bp.x, bp.z) + 8.0,
          z: bp.z,
          text: this.director.bossReadyToSummon ? "敲钟唤首领" : "古钟祭坛",
          color: "#E5B94C",
          badge: nearbyId === "boss_altar" ? "F" : undefined,
          prominent: this.director.bossReadyToSummon,
        });
      }
    }
    return labels;
  }

  togglePause(): void {
    if (this.mode === "playing") this.mode = "paused";
    else if (this.mode === "paused") this.mode = "playing";
    this.pushHud();
  }

  toggleMute(): void {
    const next = !this.synth.isMuted;
    this.synth.setMuted(next);
    this.save.setMuted(next);
    this.pushHud();
  }

  setPaceMode(mode: PaceMode): void {
    this.save.setPaceMode(mode);
    this.pushHud();
  }

  setDifficulty(diff: DifficultyId): void {
    this.save.setDifficulty(diff);
    this.director.difficulty = diff;
    this.applyCultivationSnapshot();
    this.showNotice(`难度切换 · ${DIFFICULTIES_DATA[diff].name}`, 2.0);
    this.pushHud();
  }

  setRunMode(mode: "campaign" | "secret_realm"): void {
    this.save.setRunMode(mode);
    if (this.mode !== "town") {
      if (mode === "secret_realm") {
        const sDef = SECRET_REALMS_DATA[this.save.snapshot.selectedSecretRealm];
        this.env.setStage(getStageDef(sDef.biomeStage));
      } else {
        this.env.setStage(getStageDef(this.save.snapshot.selectedStage));
      }
    }
    this.pushHud();
  }

  selectSecretRealm(id: SecretRealmId): void {
    this.save.selectSecretRealm(id);
    const sDef = SECRET_REALMS_DATA[id];
    const stageDef = getStageDef(sDef.biomeStage);
    if (this.mode !== "town") {
      this.env.setStage(stageDef);
      this.player.stageRimStyle = stageDef.rimStyle;
      this.player.stageSpeedBonus = stageDef.moveSpeedBonus;
      this.horde.stageRimStyle = stageDef.rimStyle;
      this.synth.setStageMode(stageDef.id);
    }
    this.pushHud();
  }

  setSecretRealmTier(tier: number): void {
    this.save.setSecretRealmTier(tier);
    this.pushHud();
  }

  equipItem(uid: string): boolean {
    const ok = this.save.equipItem(uid);
    if (ok) {
      this.applyCultivationSnapshot();
      this.synth.playPickup();
    }
    this.pushHud();
    return ok;
  }

  equipBestAll(): number {
    const n = this.save.equipBestAll();
    if (n > 0) {
      this.applyCultivationSnapshot();
      this.synth.playPickup();
      this.showNotice(`一键换装 · 替换 ${n} 件更强神装`, 2.0);
    }
    this.pushHud();
    return n;
  }

  salvageItem(uid: string): { stones: number; iron: number } {
    const res = this.save.salvageItem(uid);
    if (res.stones > 0) this.synth.playPickup();
    this.pushHud();
    return res;
  }

  salvageByMaxRarity(maxRarity: "common" | "spirit" | "treasure"): void {
    const res = this.save.salvageByMaxRarity(maxRarity);
    if (res.count > 0) {
      this.synth.playPickup();
      this.showNotice(`分解 ${res.count} 件 · 灵石 +${res.stones} · 玄铁 +${res.iron}`, 2.4);
    }
    this.pushHud();
  }

  setAutoSalvage(rarity: AutoSalvageRarity): void {
    this.save.setAutoSalvage(rarity);
    this.pushHud();
  }

  enhanceSlot(slot: EquipSlot): boolean {
    const ok = this.save.enhanceSlot(slot);
    if (ok) {
      this.applyCultivationSnapshot();
      this.synth.playBreakthrough();
      this.showNotice(`炼器强化 · ${EQUIP_SLOT_META[slot].name} +${this.save.snapshot.equipEnhanceLevels[slot]}`, 1.8);
    }
    this.pushHud();
    return ok;
  }

  reforgeEquippedSlot(slot: EquipSlot): boolean {
    const ok = this.save.reforgeEquippedSlot(slot);
    if (ok) {
      this.applyCultivationSnapshot();
      this.synth.playIntentFull();
      this.showNotice(`洗炼重铸 · ${EQUIP_SLOT_META[slot].name}词条已焕新`, 1.8);
    }
    this.pushHud();
    return ok;
  }

  learnOrUnlockArt(artId: ArtId): boolean {
    const res = this.save.learnOrUnlockArt(artId, false);
    if (res.ok && res.isNew) {
      this.arts.applyRpgLoadout(this.save.snapshot);
      this.applyCultivationSnapshot();
      this.synth.playBreakthrough();
      this.showNotice(`参悟神通 · 《${ARTS_DATA[artId].name}》`, 2.2);
    }
    this.pushHud();
    return res.ok;
  }

  upgradeArt(artId: ArtId): boolean {
    const ok = this.save.upgradeArt(artId);
    if (ok) {
      this.arts.applyRpgLoadout(this.save.snapshot);
      this.applyCultivationSnapshot();
      this.synth.playPickup();
      this.showNotice(`神通精进 · 《${ARTS_DATA[artId].name}》Lv.${this.save.snapshot.learnedArts[artId]}`, 1.8);
    }
    this.pushHud();
    return ok;
  }

  toggleEquipArt(artId: ArtId): boolean {
    const ok = this.save.toggleEquipArt(artId);
    if (ok) {
      this.arts.applyRpgLoadout(this.save.snapshot);
      this.applyCultivationSnapshot();
      this.synth.playPickup();
    }
    this.pushHud();
    return ok;
  }

  refineTreasure(id: TreasureId): boolean {
    const ok = this.save.refineTreasure(id);
    if (ok) {
      this.applyCultivationSnapshot();
      this.synth.playBreakthrough();
      this.showNotice(`法宝升星 · 「${TREASURES_DATA[id].name}」${this.save.snapshot.unlockedTreasures[id]}★`, 2.2);
    }
    this.pushHud();
    return ok;
  }

  equipTreasure(id: TreasureId, slotIdx: 0 | 1): boolean {
    const ok = this.save.equipTreasure(id, slotIdx);
    if (ok) {
      this.applyCultivationSnapshot();
      this.synth.playPickup();
    }
    this.pushHud();
    return ok;
  }

  pillBreakthroughRealm(): boolean {
    const curRealm = RPG_REALMS_DATA[this.save.snapshot.rpgRealmIndex];
    if (this.save.snapshot.playerLevel < curRealm.levelCap) return false;
    const ok = this.save.completeRealmBreakthrough(true);
    if (ok) {
      this.applyCultivationSnapshot();
      const tierUp = this.syncPlayerForm(0, true);
      this.triggerAscensionVfx(true, tierUp ? this.player.formName : undefined);
      this.synth.playBreakthrough();
      const newR = RPG_REALMS_DATA[this.save.snapshot.rpgRealmIndex];
      this.showNotice(`服丹破境 · 晋升「${newR.name}」（上限 Lv.${newR.levelCap}）`, 3.4);
    }
    this.pushHud();
    return ok;
  }

  exportSaveCode(): string {
    return this.save.exportSaveCode();
  }

  importSaveCode(code: string): boolean {
    const ok = this.save.importSaveCode(code);
    if (ok) {
      this.applyCultivationSnapshot();
      this.arts.applyRpgLoadout(this.save.snapshot);
      this.syncPlayerForm(0, true);
      this.sceneMgr.setPitchMode(this.save.snapshot.cameraPitchMode ?? "scroll");
      this.sceneMgr.setZoom(this.save.snapshot.cameraZoom ?? 1.0);
      if (this.mode !== "town") {
        this.env.setStage(getStageDef(this.save.snapshot.selectedStage));
      }
      this.showNotice("存档导入成功！", 2.4);
      this.pushHud();
    }
    return ok;
  }

  setCalamityLevel(level: number): void {
    this.save.setCalamityLevel(level);
    this.pushHud();
  }

  selectStage(stage: StageId): void {
    if (this.save.selectStage(stage)) {
      this.save.setRunMode("campaign");
      const def = getStageDef(stage);
      if (this.mode !== "town") {
        this.env.setStage(def);
        this.player.stageRimStyle = def.rimStyle;
        this.player.stageSpeedBonus = def.moveSpeedBonus;
        this.horde.stageRimStyle = def.rimStyle;
        this.synth.setStageMode(stage);
      }
      this.pushHud();
    }
  }

  unlockStage(stage: StageId): boolean {
    const def = getStageDef(stage);
    const ok = this.save.unlockStage(stage, def.unlockCost);
    if (ok) {
      this.synth.playPickup();
      if (this.mode !== "town") {
        this.env.setStage(def);
        this.player.stageRimStyle = def.rimStyle;
        this.player.stageSpeedBonus = def.moveSpeedBonus;
        this.horde.stageRimStyle = def.rimStyle;
        this.synth.setStageMode(stage);
      }
    }
    this.pushHud();
    return ok;
  }

  selectMainArt(artId: ArtId): void {
    if (this.save.selectMainArt(artId)) {
      this.arts.applyRpgLoadout(this.save.snapshot);
      this.applyCultivationSnapshot();
      this.syncPlayerForm(0, true);
      this.pushHud();
    }
  }

  relicAction(relicId: RelicId): void {
    const def = getRelicDef(relicId);
    if (this.save.unlockRelic(relicId, def.cost)) {
      this.synth.playPickup();
    }
    this.pushHud();
  }

  selectRoot(root: RootId): void {
    if (this.save.selectRoot(root)) {
      this.applyCultivationSnapshot();
      this.pushHud();
    }
  }

  upgradeRoot(root: RootId): boolean {
    const def = getRootDef(root);
    const ok = this.save.upgradeRoot(root, def.costs);
    if (ok) {
      this.applyCultivationSnapshot();
      this.synth.playPickup();
    }
    this.pushHud();
    return ok;
  }

  upgradeMeridian(id: MeridianId): boolean {
    const ok = this.save.upgradeMeridian(id);
    if (ok) {
      this.applyCultivationSnapshot();
      this.syncPlayerForm(0, true);
      const def = getMeridianDef(id);
      this.showNotice(`周天通脉 · ${def.name} +1重`, 2.0);
      this.synth.playPickup();
    }
    this.pushHud();
    return ok;
  }

  resetMeridians(): number {
    const refund = this.save.resetMeridians();
    this.applyCultivationSnapshot();
    this.syncPlayerForm(0, true);
    if (refund > 0) {
      this.showNotice(`散功重修 · 无损返还 ${refund} 灵石`, 2.6);
      this.synth.playBreakthrough();
    }
    this.pushHud();
    return refund;
  }

  rerollChoices(): boolean {
    if (this.mode !== "levelup" || this.rerollsLeft <= 0) return false;
    const prevIds = new Set<string>(this.choices.filter((c) => c.kind === "art").map((c) => c.id));
    this.rerollsLeft -= 1;
    this.choices = this.arts.buildUpgradeChoices(false, prevIds);
    this.synth.playIntentFull();
    this.showNotice(`逆天改命 · 剩 ${this.rerollsLeft} 次重掷`, 2.0);
    this.pushHud();
    return true;
  }

  selectChoice(index: number): void {
    if (this.mode === "encounter") {
      const picked = this.encounterChoices[index];
      if (!picked) return;
      if (picked.id === "blood_temper") {
        this.player.grantFullIntent();
        this.arts.runDamageBonus += 0.25;
        const item = generateEquipmentDrop(
          this.director.targetEnemyLevel + 1,
          DIFFICULTIES_DATA[this.director.difficulty].rarityBonus + 0.35,
          { guaranteedMin: "epic" }
        );
        this.save.addEquipmentToBag(item);
        this.loot.addHighlight(`【${EQUIP_RARITY_META[item.rarity].name}】${item.name}`, EQUIP_RARITY_META[item.rarity].color);
        this.showNotice(`以血饲剑 · 全伤+25% · 得「${item.name}」`, 3.2);
      } else if (picked.id === "stele_rubbing") {
        this.loot.xpShrineMult += 0.35;
        this.arts.runDamageBonus += 0.18;
        this.save.addCurrency("dao", 1);
        this.showNotice("古碑拓印 · 经验+35% · 全伤+18% · 悟道点+1", 3.2);
      } else {
        this.player.heal(this.player.maxHp * 0.6);
        this.save.addCurrency("pills", 1);
        this.save.addCurrency("stones", 120);
        this.showNotice("丹鼎余温 · 回春60% · 破境丹+1 · 灵石+120", 3.2);
      }
      this.synth.playBreakthrough();
      this.triggerAscensionVfx(false);
      this.encounterChoices = [];
      this.mode = "playing";
      this.pushHud();
      return;
    }

    if (this.mode !== "levelup") return;
    const picked = this.choices[index];
    if (!picked) return;
    const unlockedFusion = this.arts.applyChoice(picked, this.player);
    if (unlockedFusion) {
      this.save.unlockFusion(unlockedFusion);
      this.arts.codexMasteryCount = this.save.snapshot.unlockedFusions.length;
      const rec = FUSION_RECIPES.find((r) => r.id === unlockedFusion)!;
      this.synth.playBreakthrough();
      this.showNotice(`合道演化 · 《${rec.name}》成！`, 4.0);
    } else {
      this.synth.playPickup();
    }
    this.syncPlayerForm(0, false);
    const tierIncreased = this.player.formTier > this.preModalFormTier;
    this.preModalFormTier = this.player.formTier;
    this.triggerAscensionVfx(
      tierIncreased || Boolean(unlockedFusion),
      tierIncreased && !unlockedFusion ? this.player.formName : undefined
    );
    this.choices = [];
    this.mode = "playing";
    this.pushHud();
  }

  private showNotice(text: string, duration = 2.8): void {
    this.noticeText = text;
    this.noticeTimer = duration;
  }

  private openLevelUp(biasFusion = false): void {
    this.preModalFormTier = this.player.formTier;
    this.syncPlayerForm(0, false);
    this.triggerAscensionVfx(false);
    this.choices = this.arts.buildUpgradeChoices(biasFusion);
    this.mode = "levelup";
    this.synth.playLevelUp();
    this.pushHud();
  }

  private openEncounter(): void {
    this.encounterChoices = [...ENCOUNTER_CHOICES];
    this.mode = "encounter";
    this.synth.playLevelUp();
    this.pushHud();
  }

  private handleKill = (payload: KillCallbackPayload): void => {
    this.synth.registerKill(1);
    const gourdLv = this.arts.passives.get("green_gourd") ?? 0;
    const dropHeal =
      payload.isElite && (gourdLv >= 4 || Math.random() < 0.45 + gourdLv * 0.14);
    this.horde.spawnOrb(payload.x, payload.z, payload.xpValue, dropHeal ? 32 + gourdLv * 8 : 0);

    // Life on kill from gear & Asura Banner treasure
    const lok = this.currentLifeOnKill + (this.loot.asuraBannerTimer > 0 ? 3.5 : 0);
    if (lok > 0) this.player.heal(lok);

    if (payload.isElite) {
      this.elitesKilled += 1;
      this.save.recordQuestEvent("kill_elites", 1);
      this.synth.playArmorBreak();
      this.triggerHitstop(0.028, false);
      if (this.save.snapshot.selectedRelic === "jade_cleave") {
        this.player.swordIntent = Math.min(1, this.player.swordIntent + 0.25);
      }
    }
    if (this.player.inBloodFountain) {
      this.player.heal(1.5);
    }
    if (payload.kind === "banner_monk") {
      this.player.swordIntent = Math.min(1, this.player.swordIntent + 0.15);
      this.showNotice("斩旗破阵 · 剑意微涨", 1.5);
    }

    if (Math.random() < 0.52) {
      this.env.paintSplatter(payload.x, payload.z, 1.65, "rgba(22,26,28,0.34)");
    }

    this.loot.onMonsterKilled(
      payload,
      this.save.snapshot,
      this.director.runKind,
      this.director.targetEnemyLevel,
      this.director.difficulty,
      this.director.secretRealmId,
      this.lastRpgLootLuck
    );
    if (this.mode === "playing") {
      this.director.onMonsterKilledProgress(
        payload.isElite,
        payload.x,
        payload.z,
        this.player,
        this.horde,
        this.buildDirectorCb()
      );
    }
    this.arts.onMonsterKilledExtra(payload, this.player, this.horde, this.buildCombatCb());
  };

  private handlePlayerHit = (damage: number): void => {
    const qiankunLv = this.arts.passives.get("qiankun_mind") ?? 0;
    if (this.player.takeDamage(damage, qiankunLv)) {
      this.sceneMgr.triggerShockwave(this.player.x, this.player.z, 0.016);
      if (this.player.hp <= 0) {
        if (this.revivesLeft > 0) {
          this.revivesLeft -= 1;
          this.player.hp = Math.max(1, Math.round(this.player.maxHp * 0.45));
          this.player.invulnTimer = 1.8;
          this.player.hitFlash = 0;
          this.player.grantFullIntent();
          const dmgMult = this.arts.getGlobalDamageMult(this.player.root, this.player.rootLevel);
          const buf: number[] = [];
          this.horde.grid.queryRadius(this.player.x, this.player.z, 9.5, buf);
          for (const idx of buf) {
            const m = this.horde.monsters[idx];
            if (!m || !m.active || m.dissolve > 0) continue;
            const dx = m.x - this.player.x;
            const dz = m.z - this.player.z;
            const d = Math.hypot(dx, dz) || 1;
            this.horde.damageMonster(
              idx,
              260 * dmgMult,
              "fire",
              (dx / d) * 18,
              (dz / d) * 18,
              this.handleKill,
              true,
              "realm_zone"
            );
          }
          for (let i = this.director.enemyProjectiles.length - 1; i >= 0; i--) {
            const p = this.director.enemyProjectiles[i];
            if (Math.hypot(p.x - this.player.x, p.z - this.player.z) <= 11.0) {
              p.active = false;
              p.life = 0;
              this.director.enemyProjectiles.splice(i, 1);
            }
          }
          this.arts.spawnBloomLotus(1, this.player.x, 0.2, this.player.z, 8.8, 0.72, "#E8A23C", 1.2);
          this.sceneMgr.triggerShockwave(this.player.x, this.player.z, 0.04);
          this.sceneMgr.triggerThunderFlash(0.35);
          this.synth.playBreakthrough();
          this.showNotice(`涅槃护心 · 真灵不灭（余 ${this.revivesLeft} 次）`, 3.2);
          this.pushHud();
          return;
        }
        this.finishRun("defeat");
      }
    }
  };

  private buildCombatCb() {
    return {
      onKill: this.handleKill,
      onBossDamage: (amount: number, school: SchoolId, source: DamageSourceId = this.arts.mainArtId) => {
        const t = this.director.tribulation;
        if (t.active && t.bossKind !== "none") {
          const scaledAmt = amount * this.arts.getSchoolDamageMult(school);
          const dx = t.bossX - this.player.x;
          const dz = t.bossZ - this.player.z;
          const d = Math.hypot(dx, dz) || 1;
          this.horde.spawnHitStreak(
            t.bossX + (Math.random() - 0.5) * 1.4,
            1.6 + Math.random() * 1.1,
            t.bossZ,
            Math.atan2(dz, dx),
            2.6,
            0.3,
            school,
            true
          );
          this.horde.spawnDirectionalBurst(
            t.bossX,
            1.4,
            t.bossZ,
            dx / d,
            dz / d,
            3,
            0.96,
            0.82,
            0.44,
            7.2,
            0.24,
            true
          );
          this.synth.registerHit(school, true);
          const actualBossDmg = Math.max(0, Math.min(t.bossHp, scaledAmt));
          const bossWillDie = t.bossHp - scaledAmt <= 0;
          if (actualBossDmg >= 1 && this.mode === "playing") {
            this.combatText.spawn(
              t.bossX,
              2.6 + (isFinalAscensionBoss(t.bossKind) ? 1.8 : 0.6),
              t.bossZ,
              actualBossDmg,
              school,
              true,
              false,
              true
            );
          }
          this.recordDamageStat(source, actualBossDmg, bossWillDie);
          this.director.damageBoss(scaledAmt, this.buildDirectorCb(), dx);
        }
      },
      onShockwave: (x: number, z: number, amp: number) => {
        this.sceneMgr.triggerShockwave(x, z, amp);
      },
      onPaintSplatter: (x: number, z: number, radius: number, color: string) => {
        this.env.paintSplatter(x, z, radius, color);
      },
      onThunderVfx: (strength: number) => {
        this.sceneMgr.triggerThunderFlash(strength);
      },
      onCinemaClimax: (strength: number, duration: number) => {
        this.sceneMgr.triggerCinemaClimax(strength, duration);
      },
      onMainHitAt: (x: number, z: number) => {
        this.director.chargeSteleAt(x, z, 0.08, this.buildDirectorCb());
      },
      getBossTarget: () => ({
        active: this.director.tribulation.active && this.director.tribulation.bossKind !== "none",
        x: this.director.tribulation.bossX,
        z: this.director.tribulation.bossZ,
        radius: isFinalAscensionBoss(this.director.tribulation.bossKind) ? 4.4 : 2.3,
      }),
    };
  }

  private buildDirectorCb() {
    return {
      onKill: this.handleKill,
      onPlayerHit: this.handlePlayerHit,
      onBorrowThunder: () => {
        if (this.player.grantFullIntent()) {
          this.synth.playIntentFull();
          this.showNotice("借雷淬剑 · 剑意圆满", 2.2);
          this.sceneMgr.triggerThunderFlash(0.45);
          if (this.save.snapshot.selectedRelic === "jade_thunder") {
            this.sceneMgr.triggerShockwave(this.player.x, this.player.z, 0.032);
            const buf: number[] = [];
            this.horde.grid.queryRadius(this.player.x, this.player.z, 10, buf);
            for (const idx of buf) {
              const m = this.horde.monsters[idx];
              if (m && m.active && m.dissolve === 0) {
                const dx = m.x - this.player.x;
                const dz = m.z - this.player.z;
                const d = Math.hypot(dx, dz) || 1;
                this.horde.damageMonster(idx, 120, "thunder", (dx / d) * 12, (dz / d) * 12, this.handleKill, false, "realm_zone");
              }
            }
          }
        }
      },
      onThunderStrike: (x: number, z: number) => {
        this.synth.playThunder();
        this.sceneMgr.triggerThunderFlash(0.22);
        this.sceneMgr.triggerShockwave(x, z, 0.016);
        this.arts.lightningBolts.push({
          x1: x + (Math.random() - 0.5) * 2.2,
          y1: 28,
          z1: z,
          x2: x,
          y2: 0.2,
          z2: z,
          color: "#E8DFB8",
          life: 0.58,
          maxLife: 0.58,
          width: 0.72,
        });
        this.env.paintSplatter(x, z, 2.8, "rgba(32,36,48,0.42)");
      },
      onBossPhaseChange: (_bossKind: string, phase: number) => {
        this.synth.playArmorBreak();
        this.triggerHitstop(0.05, true);
        this.sceneMgr.triggerShockwave(this.director.tribulation.bossX, this.director.tribulation.bossZ, 0.042);
        this.showNotice(`妖王怒涌 · 第${phase}劫！`, 2.2);
      },
      onBreakthrough: (realm: RealmId, title: string, grantBiasLevelup: boolean) => {
        this.save.unlockRealm(realm);
        this.synth.playBreakthrough();
        this.player.heal(this.player.maxHp * 0.45);
        this.syncPlayerForm(0, false);
        this.triggerAscensionVfx(true);
        this.showNotice(title, 4.0);
        if (grantBiasLevelup) {
          this.pendingBiasLevelup = true;
        }
      },
      onEncounterOpen: () => {
        this.openEncounter();
      },
      onVictory: () => {
        this.ascended = true;
        this.save.unlockRealm("ascension");
        this.loot.onBossKilled(
          this.player.x,
          this.player.z,
          this.save.snapshot,
          this.director.targetEnemyLevel,
          this.director.difficulty,
          this.director.secretRealmId,
          this.director.runKind,
          this.lastRpgLootLuck,
          true,
          this.buildLootCb()
        );
        this.loot.vacuumAll(this.save.snapshot, this.buildLootCb());
        this.synth.playBreakthrough();
        this.finishRun("victory");
      },
      onSecretWaveBossKilled: (bx: number, bz: number, wave: number) => {
        this.save.recordSecretWave(this.director.secretRealmId, wave);
        this.player.heal(this.player.maxHp * 0.35);
        this.loot.onBossKilled(
          bx,
          bz,
          this.save.snapshot,
          this.director.targetEnemyLevel,
          this.director.difficulty,
          this.director.secretRealmId,
          "secret_realm",
          this.lastRpgLootLuck,
          false,
          this.buildLootCb()
        );
        this.synth.playBreakthrough();
      },
      onFrostBurst: (x: number, z: number) => {
        this.synth.playUnsheathe(true);
        this.triggerHitstop(0.03, false);
        this.arts.triggerFrostExplosion(x, z, this.horde, this.buildCombatCb());
      },
      onSteleBurst: (x: number, z: number) => {
        this.synth.playUnsheathe(false);
        this.arts.spawnSteleBarrage(
          x,
          z,
          95 * this.arts.getGlobalDamageMult(this.player.root, this.player.rootLevel)
        );
      },
      onZoneBlast: (
        kind: "lava" | "abyss" | "lotus" | "cloud" | "star" | "thunder" | "chaos",
        x: number,
        z: number
      ) => {
        const dmgMult = this.arts.getGlobalDamageMult(this.player.root, this.player.rootLevel);
        const buf: number[] = [];
        if (kind === "lava" || kind === "abyss" || kind === "lotus" || kind === "thunder" || kind === "chaos") {
          const rad = kind === "abyss" ? 10 : kind === "chaos" ? 11 : kind === "lotus" ? 7.5 : kind === "thunder" ? 6.5 : 5.4;
          const dmg = (kind === "abyss" ? 340 : kind === "lava" ? 320 : kind === "thunder" ? 260 : kind === "chaos" ? 360 : 185) * dmgMult;
          const school: SchoolId = kind === "lava" ? "fire" : kind === "abyss" || kind === "thunder" ? "thunder" : kind === "chaos" ? "array" : "sword";
          this.horde.grid.queryRadius(x, z, rad, buf);
          for (const idx of buf) {
            this.horde.damageMonster(idx, dmg, school, 0, 0, this.handleKill, false, "realm_zone");
          }
          this.sceneMgr.triggerShockwave(x, z, kind === "chaos" ? 0.036 : 0.024);
          if (kind === "abyss" || kind === "thunder") {
            this.arts.lightningBolts.push({ x1: x, y1: 24, z1: z, x2: x, y2: 0.2, z2: z, color: "#D6AEFF", life: 0.48, maxLife: 0.48, width: 0.65 });
          } else if (kind === "lava") {
            this.env.paintSplatter(x, z, 3.8, "rgba(218,76,26,0.45)");
          } else if (kind === "lotus") {
            this.synth.playPickup();
          }
        } else if (kind === "cloud") {
          this.arts.spawnSteleBarrage(x, z, 88 * dmgMult);
          this.synth.playUnsheathe(false);
        } else if (kind === "star") {
          const near = this.horde.grid.queryRadius(x, z, 18, buf);
          const targetIdx = near[0];
          const tx = targetIdx !== undefined ? this.horde.monsters[targetIdx].x : x + 4;
          const tz = targetIdx !== undefined ? this.horde.monsters[targetIdx].z : z;
          if (targetIdx !== undefined) {
            this.horde.damageMonster(targetIdx, 280 * dmgMult, "thunder", 0, 0, this.handleKill, false, "realm_zone");
          }
          this.arts.lightningBolts.push({ x1: tx, y1: 26, z1: tz, x2: tx, y2: 0.2, z2: tz, color: "#F7DC88", life: 0.42, maxLife: 0.42, width: 0.56 });
        }
      },
      onNotice: (text: string, duration: number) => {
        this.showNotice(text, duration);
      },
    };
  }

  private recordDamageStat(source: DamageSourceId, dealt: number, killed: boolean): void {
    if (dealt <= 0 && !killed) return;
    let entry = this.damageStats.get(source);
    if (!entry) {
      entry = { damage: 0, kills: 0 };
      this.damageStats.set(source, entry);
    }
    entry.damage += Math.max(0, dealt);
    if (killed) entry.kills += 1;
  }

  private buildRunStats(): { skillStats: SkillDamageEntry[]; metrics: RunCombatMetrics } {
    const durationSec = Math.max(1, Math.max(this.wallElapsed, this.elapsed));
    let totalDamage = 0;
    for (const row of this.damageStats.values()) totalDamage += row.damage;

    const skillStats: SkillDamageEntry[] = [];
    for (const [id, row] of this.damageStats.entries()) {
      if (row.damage <= 0 && row.kills <= 0) continue;
      let name: string;
      let school: SchoolId;
      let kind: SkillDamageEntry["kind"];
      let level: number;
      let maxLevel: number;
      let color: string;

      if (id === "unsheathe_cleave") {
        name = "惊鸿拔剑";
        school = "sword";
        kind = "cleave";
        level = 1;
        maxLevel = 1;
        color = "#2B7A78";
      } else if (id === "realm_zone") {
        name = "地脉天威";
        school = "array";
        kind = "zone";
        level = 1;
        maxLevel = 1;
        color = "#7C5C0D";
      } else if (id === "treasure_skill" || id in TREASURES_DATA) {
        const tid = id as TreasureId;
        const tDef = TREASURES_DATA[tid];
        if (tDef) {
          name = tDef.name;
          school = tDef.school;
          kind = "treasure";
          level = this.save.snapshot.unlockedTreasures[tid] ?? 1;
          maxLevel = 5;
          color = tDef.color;
        } else {
          name = "本命法宝";
          school = "array";
          kind = "treasure";
          level = 1;
          maxLevel = 5;
          color = "#C59B27";
        }
      } else {
        const fusion = FUSION_RECIPES.find((r) => r.id === id);
        if (fusion) {
          name = fusion.name;
          school = fusion.school;
          kind = "fusion";
          level = 1;
          maxLevel = 1;
          color = fusion.color;
        } else {
          const def = ARTS_DATA[id as ArtId];
          name = def.name;
          school = def.school;
          kind = def.slot;
          level =
            def.slot === "main"
              ? this.arts.mainLevel
              : def.slot === "sub"
                ? (this.arts.subArts.get(id as ArtId) ?? 1)
                : (this.arts.passives.get(id as ArtId) ?? 1);
          maxLevel = def.maxLevel;
          color = def.color;
        }
      }

      skillStats.push({
        id,
        name,
        school,
        kind,
        level,
        maxLevel,
        damage: Math.round(row.damage),
        kills: row.kills,
        dps: Math.round(row.damage / durationSec),
        sharePct: totalDamage > 0 ? Math.round((row.damage / totalDamage) * 1000) / 10 : 0,
        color,
      });
    }

    skillStats.sort((a, b) => b.damage - a.damage || b.kills - a.kills);
    const metrics: RunCombatMetrics = {
      totalDamage: Math.round(totalDamage),
      dps: Math.round(totalDamage / durationSec),
      damageTaken: Math.round(this.player.damageTakenTotal),
      totalHealed: Math.round(this.player.healedTotal),
      cleaveCount: this.player.cleaveCount,
      fullCleaveCount: this.player.fullCleaveCount,
      meditateSeconds: Math.round(this.player.meditateTime * 10) / 10,
      counterHits: this.counterHits,
      elitesKilled: this.elitesKilled,
    };
    return { skillStats, metrics };
  }

  private finishRun(outcome: "victory" | "defeat"): void {
    if (this.mode === "victory" || this.mode === "defeat") return;
    if (outcome === "victory") {
      this.loot.vacuumAll(this.save.snapshot, this.buildLootCb());
    }
    const stageDef = getStageDef(this.director.stageId);
    const chapter = getChapterByStage(stageDef.id);
    const primarySchool = this.arts.getPrimarySchool();
    const fusions = Array.from(this.arts.fusions);
    const diffDef = DIFFICULTIES_DATA[this.director.difficulty];
    const fortuneMult = this.save.snapshot.selectedRelic === "jade_fortune" ? 1.25 : 1.0;

    let firstClearRewardText: string | undefined;
    let nextStageId: StageId | null | undefined;
    let ascendedRealmName: string | undefined;

    if (outcome === "victory") {
      if (this.director.runKind === "campaign") {
        const clearRes = this.save.markChapterCleared(stageDef.id);
        firstClearRewardText = clearRes.firstClear ? clearRes.rewardText : undefined;
        nextStageId = clearRes.nextStageId;
      } else if (this.director.runKind === "tribulation") {
        const promoted = this.save.completeRealmBreakthrough(false);
        if (promoted) {
          this.applyCultivationSnapshot();
          this.syncPlayerForm(0, true);
          ascendedRealmName = RPG_REALMS_DATA[this.save.snapshot.rpgRealmIndex].name;
        }
      } else if (this.director.runKind === "secret_realm") {
        this.save.recordSecretWave(this.director.secretRealmId, this.director.secretWave);
        this.save.recordQuestEvent("secret_realm_run", 1);
      }
    }

    const soulsEarned = Math.floor(
      Math.max(
        18,
        this.horde.totalKills * 0.45 +
          this.director.targetEnemyLevel * 1.8 +
          fusions.length * 35 +
          (outcome === "victory" ? 80 : 0)
      ) *
        diffDef.dropRateMult *
        fortuneMult
    );
    const { skillStats, metrics } = this.buildRunStats();
    const curRealmDef = RPG_REALMS_DATA[this.save.snapshot.rpgRealmIndex];
    const placeName =
      this.director.runKind === "secret_realm"
        ? SECRET_REALMS_DATA[this.director.secretRealmId].name
        : this.director.runKind === "tribulation"
          ? `天劫 · ${curRealmDef.name}`
          : stageDef.name;

    const record: VerdictRecord = {
      id: `${Date.now()}`,
      timestamp: Date.now(),
      outcome,
      paceMode: this.save.snapshot.paceMode,
      stageId: stageDef.id,
      stageName: placeName,
      mainArtId: this.arts.mainArtId,
      mainArtName: ARTS_DATA[this.arts.mainArtId].name,
      realmName: `${curRealmDef.name} Lv.${this.save.snapshot.playerLevel}`,
      elapsed: Math.max(this.wallElapsed, this.elapsed),
      kills: this.horde.totalKills,
      rootName: getRootDef(this.player.root).name,
      primarySchool,
      fusions,
      soulsEarned,
      calamityLevel: this.director.calamityLevel,
      poem: generateVerdictPoem(
        outcome,
        outcome === "victory" ? "ascension" : "core",
        primarySchool,
        this.horde.totalKills + Math.floor(this.elapsed)
      ),
      skillStats,
      metrics,
      runKind: this.director.runKind,
      difficulty: this.director.difficulty,
      chapterNum: this.director.runKind === "campaign" ? chapter.chapterNum : undefined,
      secretWave: this.director.runKind === "secret_realm" ? this.director.secretWave : undefined,
      levelsGained: this.runLevelsGained,
      lootHighlights: [...this.loot.runLoot.highlights],
      firstClearRewardText,
      nextStageId,
      ascendedRealmName,
    };

    this.latestVerdict = record;
    this.save.recordRun(record);
    this.sceneMgr.setMonoInvert(0);
    this.mode = outcome;
    this.pushHud();
  }

  step(dt: number): void {
    this.ambientElapsed += dt;
    this.env.inCombat = this.mode !== "menu" && this.mode !== "town";
    if (this.noticeTimer > 0) this.noticeTimer = Math.max(0, this.noticeTimer - dt);
    if (this.hitstopCooldown > 0) this.hitstopCooldown = Math.max(0, this.hitstopCooldown - dt);
    if (this.levelUpBurstTimer > 0) {
      this.levelUpBurstTimer = Math.max(0, this.levelUpBurstTimer - dt);
    }
    const rawBurst = this.levelUpBurstTimer / Math.max(0.01, this.levelUpBurstMax);
    this.player.levelUpBurst =
      this.mode === "levelup"
        ? Math.max(rawBurst, 0.52 + 0.12 * Math.sin(this.ambientElapsed * 4.0))
        : rawBurst;
    this.syncPlayerForm(dt, this.mode === "menu" || this.mode === "town");

    const realmInfo = getRealmAtTime(
      this.elapsed,
      this.save.snapshot.paceMode,
      this.ascended
    );

    const darkStormMix = this.env.darkMix;
    const bossActive =
      this.director.tribulation.active && isFinalAscensionBoss(this.director.tribulation.bossKind);

    if (this.mode === "town") {
      if (!this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen) {
        let mx = this.touchMoveX;
        let mz = this.touchMoveZ;
        if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) mz -= 1;
        if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) mz += 1;
        if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) mx -= 1;
        if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) mx += 1;

        let mouseWorldX = this.player.x;
        let mouseWorldZ = this.player.z;
        if (this.mouseActive) {
          const hit = this.sceneMgr.screenToGround(this.mouseNdcX, this.mouseNdcY);
          if (hit) {
            mouseWorldX = hit.x;
            mouseWorldZ = hit.z;
          }
        }
        const dashPressed = this.dashQueued;
        this.dashQueued = false;
        const shiftHeld = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
        this.player.update(
          dt,
          { moveX: mx, moveZ: mz, dashPressed, shiftHeld, mouseActive: this.mouseActive, mouseWorldX, mouseWorldZ },
          0,
          0,
          this.arts.passives.get("wind_step") ?? 0,
          0,
          0,
          false
        );
        const entered = this.worldMap.updateRegion(this.player.x, this.player.z);
        if (entered) this.showNotice(`抵达「${entered}」`, 2.0);
      } else {
        this.dashQueued = false;
      }

      const rain = this.env.update(
        dt,
        this.ambientElapsed,
        this.player.x,
        this.player.z,
        realmInfo.realm,
        realmInfo.nextRealm,
        realmInfo.blend,
        this.sceneMgr.scene,
        this.sceneMgr.ambientLight,
        this.sceneMgr.dirLight
      );
      this.synth.update(dt, true, rain, false);
      this.sceneMgr.updateCamera(
        dt,
        this.ambientElapsed,
        this.player.x,
        this.player.z,
        false,
        0,
        false,
        false,
        this.player.y,
        true,
        this.player.swordFlight || this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")
      );
      this.worldProps.update(this.ambientElapsed, this.player.x, this.player.y, this.player.z, this.worldMap, this.sceneMgr.camera);
      this.lightPool.update(this.ambientElapsed, this.player, this.arts, this.director, undefined);
      this.entities.update(
        this.ambientElapsed,
        this.player,
        this.horde,
        this.director.tribulation,
        this.sceneMgr.camera,
        this.sceneMgr.cameraRight,
        this.sceneMgr.cameraUp,
        0,
        false
      );
      this.vfx.update(
        this.ambientElapsed,
        this.player,
        this.arts,
        this.director,
        this.horde,
        this.sceneMgr.cameraRight,
        this.sceneMgr.cameraUp,
        undefined,
        true
      );
      const showLabels = !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen;
      const nearby = this.worldMap.findNearestInteractable(this.player.x, this.player.z, false, false);
      this.combatText.updateAndRender(
        dt,
        this.sceneMgr.camera,
        showLabels,
        undefined,
        showLabels ? this.buildTownWorldLabels(nearby?.id ?? null) : undefined
      );
      this.hudAccum += dt;
      if (this.hudAccum >= 0.1) {
        this.hudAccum = 0;
        this.pushHud();
      }
      return;
    }

    if (this.mode !== "playing") {
      const rain = this.env.update(
        dt,
        this.ambientElapsed,
        this.player.x,
        this.player.z,
        realmInfo.realm,
        realmInfo.nextRealm,
        realmInfo.blend,
        this.sceneMgr.scene,
        this.sceneMgr.ambientLight,
        this.sceneMgr.dirLight
      );
      this.synth.update(dt, this.mode === "levelup" || this.mode === "encounter", rain, false);
      this.sceneMgr.updateCamera(
        dt,
        this.ambientElapsed,
        this.player.x,
        this.player.z,
        false,
        this.player.swordIntent,
        this.mode === "menu",
        bossActive,
        this.player.y,
        false
      );
      this.worldProps.update(this.ambientElapsed, this.player.x, this.player.y, this.player.z, this.worldMap, this.sceneMgr.camera);
      this.lightPool.update(this.ambientElapsed, this.player, this.arts, this.director, this.loot.groundLoot);
      this.entities.update(
        this.ambientElapsed,
        this.player,
        this.horde,
        this.director.tribulation,
        this.sceneMgr.camera,
        this.sceneMgr.cameraRight,
        this.sceneMgr.cameraUp,
        darkStormMix,
        this.mode === "menu"
      );
      this.vfx.update(
        this.ambientElapsed,
        this.player,
        this.arts,
        this.director,
        this.horde,
        this.sceneMgr.cameraRight,
        this.sceneMgr.cameraUp,
        this.loot.groundLoot,
        false
      );
      this.combatText.updateAndRender(0, this.sceneMgr.camera, false);
      return;
    }

    // Selective Hitstop: monsters & timers freeze momentarily while streaks, ink droplets & camera kick continue!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.horde.updateParticlesAndStreaks(dt * 0.72);
      this.sceneMgr.updateCamera(
        dt,
        this.ambientElapsed,
        this.player.x,
        this.player.z,
        false,
        this.player.swordIntent,
        false,
        bossActive,
        this.player.y,
        false
      );
      this.worldProps.update(this.ambientElapsed, this.player.x, this.player.y, this.player.z, this.worldMap, this.sceneMgr.camera);
      this.lightPool.update(this.ambientElapsed, this.player, this.arts, this.director, this.loot.groundLoot);
      this.entities.update(
        this.ambientElapsed,
        this.player,
        this.horde,
        this.director.tribulation,
        this.sceneMgr.camera,
        this.sceneMgr.cameraRight,
        this.sceneMgr.cameraUp,
        darkStormMix,
        false
      );
      this.vfx.update(
        this.ambientElapsed,
        this.player,
        this.arts,
        this.director,
        this.horde,
        this.sceneMgr.cameraRight,
        this.sceneMgr.cameraUp,
        this.loot.groundLoot,
        false
      );
      const nearby = this.worldMap.findNearestInteractable(this.player.x, this.player.z, bossActive, this.director.bossReadyToSummon);
      this.combatText.updateAndRender(
        dt * 0.45,
        this.sceneMgr.camera,
        true,
        this.loot.groundLoot,
        this.buildCombatWorldLabels(nearby?.id ?? null, bossActive)
      );
      return;
    }

    this.wallElapsed += dt;

    // Input vector (keyboard + touch virtual joystick)
    let mx = this.touchMoveX;
    let mz = this.touchMoveZ;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) mz -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) mz += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) mx -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) mx += 1;

    let mouseWorldX = this.player.x;
    let mouseWorldZ = this.player.z;
    if (this.mouseActive) {
      const hit = this.sceneMgr.screenToGround(this.mouseNdcX, this.mouseNdcY);
      if (hit) {
        mouseWorldX = hit.x;
        mouseWorldZ = hit.z;
      }
    }

    const dashPressed = this.dashQueued;
    this.dashQueued = false;

    const heartLv = this.arts.passives.get("sword_heart") ?? 0;
    const gourdLv = this.arts.passives.get("green_gourd") ?? 0;
    const qiankunLv = this.arts.passives.get("qiankun_mind") ?? 0;
    const windStepLv = this.arts.passives.get("wind_step") ?? 0;
    const breathLv = this.arts.passives.get("breath_harmony") ?? 0;
    const hasStarry = this.arts.fusions.has("starry_array");
    const stillnessRelic = this.save.snapshot.selectedRelic === "jade_stillness";

    const shiftHeld = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const { cleave, justFilledIntent, dashedThisTick } = this.player.update(
      dt,
      { moveX: mx, moveZ: mz, dashPressed, shiftHeld, mouseActive: this.mouseActive, mouseWorldX, mouseWorldZ },
      heartLv,
      gourdLv,
      windStepLv,
      breathLv,
      this.arts.getMainIntentBonus(),
      stillnessRelic
    );

    const enteredRegion = this.worldMap.updateRegion(this.player.x, this.player.z);
    if (enteredRegion) {
      this.showNotice(`踏入「${enteredRegion}」`, 2.2);
    }

    this.breakableTickAccum += dt;
    if (this.breakableTickAccum >= 0.16) {
      this.breakableTickAccum = 0;
      this.smashBreakablesInRadius(this.player.x, this.player.z, 3.4);
    }

    if (justFilledIntent) {
      this.synth.playIntentFull();
    }

    const combatCb = this.buildCombatCb();
    const directorCb = this.buildDirectorCb();
    this.player.treasureInvuln = this.loot.isInvulnerableFromTreasure;
    this.arts.auraDmgMult =
      (this.player.lavaBuffTimer > 0 ? 1.25 : 1.0) *
      (this.player.chaosLawBonus ? 1.25 : 1.0) *
      this.loot.treasureAuraDmgMult;

    if (dashedThisTick) {
      this.arts.onDashTrail(this.player.x, this.player.z, this.player, this.horde, combatCb);
      this.smashBreakablesInRadius(this.player.x, this.player.z, 3.8);
    }

    if (cleave) {
      if (this.noticeText.includes("静立")) this.noticeTimer = 0;
      this.synth.playUnsheathe(cleave.isFull);
      this.triggerHitstop(cleave.isFull ? 0.052 : 0.026, cleave.isFull);
      this.sceneMgr.triggerCameraKick(
        Math.cos(cleave.angle),
        Math.sin(cleave.angle),
        cleave.isFull ? 0.85 : 0.45
      );
      this.arts.triggerUnsheatheCleave(
        cleave.isFull,
        cleave.x,
        cleave.z,
        cleave.angle,
        this.player,
        this.horde,
        combatCb
      );
      this.smashBreakablesInRadius(cleave.x, cleave.z, 6.5);
      if (this.director.isInsideBambooVortex(cleave.x, cleave.z)) {
        this.arts.spawnBambooLeaves(
          cleave.x,
          cleave.z,
          cleave.angle,
          95 * this.arts.getGlobalDamageMult(this.player.root, this.player.rootLevel)
        );
      }
      this.director.chargeSteleAt(cleave.x, cleave.z, 0.36, directorCb);
    }

    this.arts.update(dt, this.elapsed, this.player, this.horde, combatCb);
    if ((this.mode as GameMode) !== "playing") return;
    this.director.update(dt, this.wallElapsed, this.save.snapshot.paceMode, this.player, this.horde, directorCb);
    this.elapsed = this.director.progressionElapsed;
    if ((this.mode as GameMode) !== "playing") return;

    const medRadius = this.player.getMeditationRadius(qiankunLv, hasStarry);
    const magnetRadius = this.player.getMagnetRadius(qiankunLv, hasStarry);

    this.loot.update(dt, this.player, this.save.snapshot, this.lastRpgCdCut, magnetRadius, this.buildLootCb());

    this.horde.update(
      dt,
      this.player.x,
      this.player.z,
      this.player.state === "meditating",
      medRadius,
      magnetRadius,
      this.handlePlayerHit,
      (val, heal) => {
        if (heal > 0) {
          this.player.heal(heal * this.player.cultivation.pillHealMult);
          this.showNotice("吞服灵丹 · 道心微愈", 1.5);
        } else {
          const diffXp = DIFFICULTIES_DATA[this.director.difficulty].xpMult;
          const secretXp =
            this.director.runKind === "secret_realm"
              ? SECRET_REALMS_DATA[this.director.secretRealmId].xpMult *
                getSecretTierDef(this.save.snapshot.secretRealmTier).rewardMult
              : 1.0;
          const gainedXp =
            val *
            this.arts.getXpMultiplier() *
            this.lastRpgXpMult *
            diffXp *
            secretXp *
            this.loot.xpShrineMult *
            (this.player.chaosLawBonus ? 1.2 : 1.0);
          const res = this.save.addXp(gainedXp);
          this.level = this.save.snapshot.playerLevel;
          this.xp = this.save.snapshot.playerXp;
          this.xpNeeded = rpgXpForLevel(this.level);
          if (res.levelsGained > 0) {
            this.runLevelsGained += res.levelsGained;
            this.applyCultivationSnapshot();
            this.player.heal(this.player.maxHp * 0.35);
            const tierUp = this.syncPlayerForm(0, false);
            this.triggerAscensionVfx(tierUp, tierUp ? this.player.formName : undefined);
            this.synth.playLevelUp();
            if (!tierUp) {
              this.showNotice(`修为精进 · 升至 Lv.${this.level}（悟道点 +${res.levelsGained}）`, 2.4);
            }
          } else if (res.hitRealmCap && !this.notifiedRealmCap) {
            this.notifiedRealmCap = true;
            this.showNotice("境界已臻圆满 · 回云深仙镇「渡劫破境」解锁更高上限！", 3.6);
          }
          if (Math.random() < 0.25) this.synth.playPickup();
        }
      },
      this.handleKill,
      (x, z, dmg) => this.arts.triggerTalismanExplosion(x, z, dmg, this.horde, combatCb),
      (x, z, r, c) => this.env.paintSplatter(x, z, r, c)
    );
    if ((this.mode as GameMode) !== "playing") return;

    const isDemon = this.director.tribulation.active && this.director.tribulation.id === "nascent_demon";
    this.sceneMgr.setMonoInvert(isDemon ? 1 : 0);

    const rain = this.env.update(
      dt,
      this.ambientElapsed,
      this.player.x,
      this.player.z,
      realmInfo.realm,
      realmInfo.nextRealm,
      realmInfo.blend,
      this.sceneMgr.scene,
      this.sceneMgr.ambientLight,
      this.sceneMgr.dirLight
    );
    this.synth.update(dt, this.player.state === "meditating", rain, true);

    this.sceneMgr.updateCamera(
      dt,
      this.ambientElapsed,
      this.player.x,
      this.player.z,
      this.player.state === "meditating",
      this.player.swordIntent,
      false,
      bossActive,
      this.player.y,
      false,
      this.player.swordFlight || shiftHeld
    );
    this.worldProps.update(this.ambientElapsed, this.player.x, this.player.y, this.player.z, this.worldMap, this.sceneMgr.camera);
    this.lightPool.update(this.ambientElapsed, this.player, this.arts, this.director, this.loot.groundLoot);
    this.entities.update(
      this.ambientElapsed,
      this.player,
      this.horde,
      this.director.tribulation,
      this.sceneMgr.camera,
      this.sceneMgr.cameraRight,
      this.sceneMgr.cameraUp,
      darkStormMix,
      false
    );
    this.vfx.update(
      this.ambientElapsed,
      this.player,
      this.arts,
      this.director,
      this.horde,
      this.sceneMgr.cameraRight,
      this.sceneMgr.cameraUp,
      this.loot.groundLoot,
      false
    );

    if (this.pendingBiasLevelup && this.mode === "playing") {
      this.pendingBiasLevelup = false;
      this.openLevelUp(true);
    }
    const nearby = this.worldMap.findNearestInteractable(this.player.x, this.player.z, bossActive, this.director.bossReadyToSummon);
    this.combatText.updateAndRender(
      dt,
      this.sceneMgr.camera,
      true,
      this.loot.groundLoot,
      this.buildCombatWorldLabels(nearby?.id ?? null, bossActive)
    );

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.pushHud();
    }
  }

  renderFrame(): void {
    if (this.mode !== "playing" && this.mode !== "town") {
      this.combatText.updateAndRender(0, this.sceneMgr.camera, false);
    }
    this.sceneMgr.render();
  }

  pushHud(): void {
    const realmInfo = getRealmAtTime(
      this.elapsed,
      this.save.snapshot.paceMode,
      this.ascended
    );
    const mainDef = ARTS_DATA[this.arts.mainArtId];
    const isHub = this.mode === "menu" || this.mode === "town";
    const stageDef = getStageDef(isHub ? this.save.snapshot.selectedStage : this.director.stageId);
    const { skillStats, metrics } = this.buildRunStats();
    const bossActive = this.director.tribulation.active && this.director.tribulation.bossKind !== "none";
    const curPitch = this.sceneMgr.pitchMode;
    const pitchPreset = CAMERA_PITCH_PRESETS[curPitch];
    const questTracker = this.buildQuestTracker();
    const interactTarget =
      this.mode === "town" && !this.townPanelOpen && !this.activeDialogueNpc && !this.fullMapOpen
        ? this.worldMap.findNearestInteractable(this.player.x, this.player.z, false, false)
        : this.mode === "playing" && !this.fullMapOpen
          ? this.worldMap.findNearestInteractable(
              this.player.x,
              this.player.z,
              bossActive,
              this.director.bossReadyToSummon
            )
          : null;
    const srTheme =
      !this.worldMap.isTown && this.director.runKind === "secret_realm"
        ? SECRET_REALM_THEMES[this.director.secretRealmId]
        : null;
    const displayPlaceName = this.worldMap.isTown
      ? "云深仙镇"
      : srTheme
        ? srTheme.name
        : stageDef.name;
    const activeRim = this.worldMap.isTown ? 0 : srTheme?.rimStyle ?? stageDef.rimStyle;

    this.onHudUpdate({
      mode: this.mode,
      elapsed: this.elapsed,
      wallElapsed: this.wallElapsed,
      targetDuration: getTargetDuration(this.save.snapshot.paceMode),
      paceMode: this.save.snapshot.paceMode,
      stageId: stageDef.id,
      stageName: stageDef.name,
      calamityLevel: isHub ? this.save.snapshot.calamityLevel : this.director.calamityLevel,
      selectedRelic: this.save.snapshot.selectedRelic,
      realmId: realmInfo.realm.id,
      realmName: realmInfo.realm.name,
      subRealmName: realmInfo.subRealmName,
      xpRatio: Math.min(1, this.xp / Math.max(1, this.xpNeeded)),
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      swordIntent: this.player.swordIntent,
      playerState: this.player.state,
      meditateProgress: this.player.meditateProgress,
      windBuffTimer: this.player.windBuffTimer,
      kills: this.horde.totalKills,
      activeMonsters: this.horde.activeCount,
      level: this.level,
      formTier: this.player.formTier,
      formName: this.player.formName,
      mainArt: {
        id: mainDef.id,
        name: mainDef.name,
        level: this.arts.mainLevel,
        color: mainDef.color,
        maxLevel: mainDef.maxLevel,
        school: mainDef.school,
        summary: mainDef.summary,
        levelNote: mainDef.levelNotes[Math.min(mainDef.levelNotes.length - 1, this.arts.mainLevel - 1)] ?? "",
      },
      subArts: Array.from(this.arts.subArts.entries()).map(([id, lv]) => {
        const d = ARTS_DATA[id];
        return {
          id,
          name: d.name,
          level: lv,
          color: d.color,
          maxLevel: d.maxLevel,
          school: d.school,
          summary: d.summary,
          levelNote: d.levelNotes[Math.min(d.levelNotes.length - 1, lv - 1)] ?? "",
        };
      }),
      passives: Array.from(this.arts.passives.entries()).map(([id, lv]) => {
        const d = ARTS_DATA[id];
        return {
          id,
          name: d.name,
          level: lv,
          color: d.color,
          maxLevel: d.maxLevel,
          school: d.school,
          summary: d.summary,
          levelNote: d.levelNotes[Math.min(d.levelNotes.length - 1, lv - 1)] ?? "",
        };
      }),
      fusions: Array.from(this.arts.fusions).map((fid) => {
        const r = FUSION_RECIPES.find((item) => item.id === fid)!;
        return { id: r.id, name: r.name, color: r.color, school: r.school, description: r.description };
      }),
      skillStats,
      metrics,
      tribulation: { ...this.director.tribulation },
      muted: this.synth.isMuted,
      fps: this.fps,
      drawCalls: this.sceneMgr.drawCalls,
      swordSouls: this.save.snapshot.swordSouls,
      noticeText: this.noticeText,
      noticeTimer: this.noticeTimer,
      choices: this.choices,
      encounterChoices: this.encounterChoices,
      rerollsLeft: this.rerollsLeft,
      maxRerolls: this.maxRerolls,
      revivesLeft: this.revivesLeft,
      cultivationTitle: this.player.cultivation.realmTitle,
      cultivationRank: this.player.cultivation.totalRanks,
      latestVerdict: this.latestVerdict,
      difficulty: isHub ? this.save.snapshot.difficulty : this.director.difficulty,
      difficultyName: DIFFICULTIES_DATA[isHub ? this.save.snapshot.difficulty : this.director.difficulty].name,
      runKind: this.director.runKind,
      rpgRealmIndex: this.save.snapshot.rpgRealmIndex,
      rpgRealmName: RPG_REALMS_DATA[this.save.snapshot.rpgRealmIndex].name,
      subjugationPct: this.director.subjugationPct,
      bossReadyToSummon: this.director.bossReadyToSummon,
      secretRealmName: SECRET_REALMS_DATA[this.director.secretRealmId].name,
      secretWave: this.director.secretWave,
      secretXpMult:
        SECRET_REALMS_DATA[this.director.secretRealmId].xpMult *
        getSecretTierDef(this.save.snapshot.secretRealmTier).rewardMult,
      equippedTreasures: ([0, 1] as const).map((idx) => {
        const tid = this.save.snapshot.equippedTreasures[idx];
        if (!tid) return null;
        const d = TREASURES_DATA[tid];
        return {
          id: tid,
          name: d.name,
          color: d.color,
          stars: this.save.snapshot.unlockedTreasures[tid] ?? 1,
          cdLeft: this.loot.treasureCooldowns[idx],
          cdMax: this.loot.treasureMaxCooldowns[idx],
          keyLabel: idx === 0 ? "E" : "Q",
        };
      }),
      runLootSummary: {
        ...this.loot.runLoot,
        highlights: [...this.loot.runLoot.highlights],
      },
      combatPower: this.lastRpgCombatPower,
      compass: {
        realmId: realmInfo.realm.id,
        world: stageDef.world,
        stageName: displayPlaceName,
        rimStyle: activeRim,
        groundStyle: srTheme?.groundStyle ?? stageDef.groundStyle,
        isDarkScene: this.env.isDarkScene,
        arenaRadius: this.worldMap.isTown ? TOWN_RADIUS : ARENA_RADIUS,
        playerX: this.player.x,
        playerZ: this.player.z,
        facingX: this.player.facingX,
        facingZ: this.player.facingZ,
        zones: this.director.zones.map((z) => ({ kind: z.kind, x: z.x, z: z.z, color: z.color })),
        boss: bossActive
          ? {
              x: this.director.tribulation.bossX,
              z: this.director.tribulation.bossZ,
              name: this.director.tribulation.bossName,
            }
          : null,
        elapsed: this.ambientElapsed,
      },
      // v6.0 HUD payloads (no Fog of War)
      townPanelOpen: this.townPanelOpen,
      cameraPitchMode: curPitch,
      cameraPitchLabel: pitchPreset.label,
      cameraZoom: this.sceneMgr.zoom,
      qualityPreset: this.sceneMgr.getQualityPreset(),
      qualityLabel: QUALITY_PRESET_META[this.sceneMgr.getQualityPreset()].label,
      interactTarget,
      questTracker,
      activeDialogue: this.buildDialogueHud(),
      fullMapOpen: this.fullMapOpen,
      currentRegionName: this.worldMap.currentRegionName,
      mapOverlayData: this.worldMap.getOverlayData(
        this.save.isActiveQuestReady(),
        Boolean(questTracker)
      ),
      swordFlight: this.player.swordFlight,
    });
  }

  getDebugState(): DebugGameState {
    const realmInfo = getRealmAtTime(
      this.elapsed,
      this.save.snapshot.paceMode,
      this.ascended
    );
    const artsList: Array<{ id: ArtId; slot: "main" | "sub" | "passive"; level: number }> = [
      { id: this.arts.mainArtId, slot: "main", level: this.arts.mainLevel },
    ];
    for (const [id, lv] of this.arts.subArts) artsList.push({ id, slot: "sub", level: lv });

    const arch = {
      ink_archer: 0,
      lunge_wolf: 0,
      banner_monk: 0,
      ember_imp: 0,
      sword_wraith: 0,
      bamboo_mantis: 0,
      frost_toad: 0,
      shield_guard: 0,
      telegraphed: 0,
    };
    for (const m of this.horde.monsters) {
      if (!m.active || m.dissolve > 0) continue;
      if (m.kind === "ink_archer") arch.ink_archer += 1;
      else if (m.kind === "lunge_wolf") {
        arch.lunge_wolf += 1;
        if (m.lungeState === "telegraph") arch.telegraphed += 1;
      } else if (m.kind === "sword_wraith") {
        arch.sword_wraith += 1;
        if (m.lungeState === "telegraph") arch.telegraphed += 1;
      } else if (m.kind === "banner_monk") arch.banner_monk += 1;
      else if (m.kind === "ember_imp") arch.ember_imp += 1;
      else if (m.kind === "bamboo_mantis") arch.bamboo_mantis += 1;
      else if (m.kind === "frost_toad") arch.frost_toad += 1;
      else if (m.kind === "shield_guard") arch.shield_guard += 1;
    }

    const isHub = this.mode === "menu" || this.mode === "town";
    const stageDef = getStageDef(isHub ? this.save.snapshot.selectedStage : this.director.stageId);
    const bossActive = this.director.tribulation.active && this.director.tribulation.bossKind !== "none";
    const nearby = this.worldMap.findNearestInteractable(
      this.player.x,
      this.player.z,
      bossActive,
      this.director.bossReadyToSummon
    );
    return {
      mode: this.mode,
      fps: this.fps,
      drawCalls: this.sceneMgr.drawCalls,
      renderStats: this.sceneMgr.getRenderStats(),
      elapsed: Number(this.elapsed.toFixed(2)),
      wallElapsed: Number(this.wallElapsed.toFixed(2)),
      targetDuration: getTargetDuration(this.save.snapshot.paceMode),
      paceMode: this.save.snapshot.paceMode,
      world: stageDef.world,
      stageId: stageDef.id,
      stageName: stageDef.name,
      groundStyle: stageDef.groundStyle,
      rimStyle: stageDef.rimStyle,
      unlockedStagesCount: this.save.snapshot.unlockedStages.length,
      calamityLevel: isHub ? this.save.snapshot.calamityLevel : this.director.calamityLevel,
      selectedRelic: this.save.snapshot.selectedRelic,
      runDamageBonus: Number(this.arts.runDamageBonus.toFixed(3)),
      arenaRadius: this.worldMap.isTown ? TOWN_RADIUS : ARENA_RADIUS,
      realm: realmInfo.realm.id,
      realmName: realmInfo.realm.name,
      subRealm: realmInfo.subRealmName,
      mainArtId: this.arts.mainArtId,
      player: {
        x: Number(this.player.x.toFixed(2)),
        z: Number(this.player.z.toFixed(2)),
        hp: Number(this.player.hp.toFixed(1)),
        maxHp: this.player.maxHp,
        state: this.player.state,
        swordIntent: Number(this.player.swordIntent.toFixed(3)),
        windBuffTimer: Number(this.player.windBuffTimer.toFixed(2)),
        root: this.player.root,
        level: this.level,
        formTier: this.player.formTier,
        formName: this.player.formName,
        levelUpBurst: Number(this.player.levelUpBurst.toFixed(3)),
      },
      activeMonsters: this.horde.activeCount,
      hitStreaksActive: this.horde.getActiveStreakCount(),
      enemyProjectiles: this.director.enemyProjectiles.length,
      archetypes: arch,
      totalKills: this.horde.totalKills,
      arts: artsList,
      passives: Array.from(this.arts.passives.entries()).map(([id, level]) => ({ id, level })),
      fusions: Array.from(this.arts.fusions),
      zones: this.director.zones.map((z) => ({
        kind: z.kind,
        x: Number(z.x.toFixed(2)),
        z: Number(z.z.toFixed(2)),
        charge: Number(z.charge.toFixed(2)),
      })),
      tribulation: {
        active: this.director.tribulation.active,
        id: this.director.tribulation.id,
        bossKind: this.director.tribulation.bossKind,
        bossHp: Math.round(this.director.tribulation.bossHp),
        bossMaxHp: Math.round(this.director.tribulation.bossMaxHp),
        bossPhase: this.director.tribulation.bossPhase,
      },
      vfx: {
        ...this.vfx.getActiveVfxCounts(),
        cinemaDim: Number(this.sceneMgr.cinemaDimValue.toFixed(3)),
      },
      swordSouls: this.save.snapshot.swordSouls,
      cultivationRank: this.player.cultivation.totalRanks,
      cultivationTitle: this.player.cultivation.realmTitle,
      rerollsLeft: this.rerollsLeft,
      revivesLeft: this.revivesLeft,
      totalDamageDealt: Math.round(Array.from(this.damageStats.values()).reduce((sum, row) => sum + row.damage, 0)),
      skillStatsCount: this.damageStats.size,
      v4: {
        dynamicLights: this.lightPool.activeCount,
        bisectedKills: this.horde.bisectedKills,
        combatPopups: this.combatText.totalCount,
        playerActionPose: this.entities.currentActionPose,
      },
      v5: {
        difficulty: isHub ? this.save.snapshot.difficulty : this.director.difficulty,
        runKind: this.director.runKind,
        playerLevel: this.save.snapshot.playerLevel,
        rpgRealmIndex: this.save.snapshot.rpgRealmIndex,
        rpgRealmName: RPG_REALMS_DATA[this.save.snapshot.rpgRealmIndex].name,
        combatPower: this.lastRpgCombatPower,
        atk: this.lastRpgAtk,
        def: this.lastRpgDef,
        critRate: Number(this.lastRpgCritRate.toFixed(3)),
        groundLootCount: this.loot.activeLootCount,
        inventoryCount: this.save.snapshot.inventory.length,
        equippedCount: Object.values(this.save.snapshot.equippedGear).filter(Boolean).length,
        learnedArtsCount: Object.keys(this.save.snapshot.learnedArts).length,
        equippedTreasures: [...this.save.snapshot.equippedTreasures],
        treasureCooldowns: [
          Number(this.loot.treasureCooldowns[0].toFixed(2)),
          Number(this.loot.treasureCooldowns[1].toFixed(2)),
        ],
        subjugationPct: Number(this.director.subjugationPct.toFixed(3)),
        bossReadyToSummon: this.director.bossReadyToSummon,
        secretWave: this.director.secretWave,
        daoPoints: this.save.snapshot.daoPoints,
        refineIron: this.save.snapshot.refineIron,
        breakthroughPills: this.save.snapshot.breakthroughPills,
        treasureEssence: this.save.snapshot.treasureEssence,
        clearedChaptersCount: this.save.snapshot.clearedChapters.length,
      },
      v6: {
        inTown: this.worldMap.isTown,
        townPanelOpen: this.townPanelOpen,
        cameraPitchMode: this.sceneMgr.pitchMode,
        cameraZoom: Number(this.sceneMgr.zoom.toFixed(2)),
        activeQuestId: this.save.snapshot.activeQuestId ?? null,
        questAccepted: this.save.snapshot.questAccepted !== false,
        questCompletedCount: this.save.snapshot.completedQuests?.length ?? 0,
        nearbyInteractId: nearby?.id ?? null,
        obstaclesCount: this.worldMap.obstacles.length,
        platformsCount: this.worldMap.platforms.length,
        chestsOpened: this.worldMap.chestsOpened,
        chestsTotal: this.worldMap.chests.length,
        breakablesBroken: this.worldMap.breakablesBroken,
        breakablesTotal: this.worldMap.breakables.length,
        currentRegionName: this.worldMap.currentRegionName,
        playerY: Number(this.player.y.toFixed(2)),
        fullMapOpen: this.fullMapOpen,
        activeSecretTheme: this.worldMap.secretRealmId,
      },
      v7: {
        townRadius: TOWN_RADIUS,
        swordFlight: this.player.swordFlight,
        cavesTotal: this.worldMap.caves.length,
        cavesExplored: this.worldMap.cavesExplored,
        waterfallsCount: this.worldMap.waterfalls.length,
        regionsCount: this.worldMap.regions.length,
        oceanEnabled: true,
        buildingsCount: this.worldMap.buildingsCount,
        layoutArchetype: this.worldMap.layoutArchetype,
        chapterStructuresCount: this.worldMap.chapterStructuresCount,
      },
    };
  }

  // Test & automation helpers
  setKeyVirtual(code: string, pressed: boolean): void {
    if (pressed) {
      this.keys.add(code);
      if (code === "Space" && this.mode === "playing") this.dashQueued = true;
    } else {
      this.keys.delete(code);
    }
  }

  debugJumpStage(stage: "foundation" | "core" | "nascent" | "dragon"): void {
    if (this.mode === "menu" || this.mode === "town" || this.mode === "victory" || this.mode === "defeat") {
      this.startNewRun();
    }
    this.mode = "playing";
    this.choices = [];
    this.encounterChoices = [];
    this.noticeText = "";
    this.noticeTimer = 0;
    this.director.triggerStageForDebug(stage, this.player, this.horde, this.save.snapshot.paceMode);
    this.elapsed = this.director.progressionElapsed;
    this.showNotice(this.director.tribulation.title, 2.2);
    this.pushHud();
  }

  debugSpawnHorde(count: number): void {
    let spawned = 0;
    const hasFinalBoss =
      this.director.tribulation.active && isFinalAscensionBoss(this.director.tribulation.bossKind);
    for (let attempt = 0; attempt < count * 2 && spawned < count; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 26;
      const lim = getArenaRadiusAtAngle(a, this.player.stageRimStyle, ARENA_RADIUS) - 4;
      const sx = Math.max(-lim, Math.min(lim, this.player.x + Math.cos(a) * dist));
      const sz = Math.max(-lim, Math.min(lim, this.player.z + Math.sin(a) * dist));
      if (hasFinalBoss && Math.hypot(sx - this.director.tribulation.bossX, sz - this.director.tribulation.bossZ) < 9.5) {
        continue;
      }
      const kind =
        spawned % 29 === 0
          ? "banner_monk"
          : spawned % 21 === 0
            ? "shield_guard"
            : spawned % 17 === 0
              ? "frost_toad"
              : spawned % 15 === 0
                ? "sword_wraith"
                : spawned % 13 === 0
                  ? "bamboo_mantis"
                  : spawned % 12 === 0
                    ? "ember_imp"
                    : spawned % 14 === 0
                      ? "lunge_wolf"
                      : spawned % 11 === 0
                        ? "ink_archer"
                        : spawned % 9 === 0
                          ? "golem"
                          : spawned % 3 === 0
                            ? "wolf"
                            : "crow";
      if (this.horde.spawnMonster(kind, sx, sz, 1.5, 1.0) >= 0) spawned += 1;
    }
    this.pushHud();
  }

  debugSpawnArchetypes(): void {
    const mScale = Math.max(1, this.arts.rpgPowerMult);
    const ai = this.horde.spawnMonster("ink_archer", this.player.x + 11.5, this.player.z - 2, 12 * mScale, 0.8);
    if (ai >= 0) this.horde.monsters[ai].aiTimer = 0.35;
    const wi = this.horde.spawnMonster("lunge_wolf", this.player.x - 6.6, this.player.z + 1.5, 18 * mScale, 0.8);
    if (wi >= 0) this.horde.monsters[wi].aiTimer = 0.35;
    this.horde.spawnMonster("banner_monk", this.player.x + 5, this.player.z - 8, 12 * mScale, 0.8);
    this.pushHud();
  }

  debugSpawnNewBestiary(): void {
    const px = this.player.x;
    const pz = this.player.z;
    const hpM = 8.0 * Math.max(1, this.arts.rpgPowerMult);
    // Semi-circle close showcase framing all 6 brand-new Song-Yuan sprites cleanly around player!
    this.horde.spawnMonster("ink_archer", px - 7.8, pz - 3.6, hpM, 0.2);
    this.horde.spawnMonster("bamboo_mantis", px - 4.2, pz - 6.2, hpM, 0.2);
    this.horde.spawnMonster("sword_wraith", px + 0.0, pz - 6.8, hpM, 0.2);
    this.horde.spawnMonster("frost_toad", px + 4.4, pz - 6.0, hpM, 0.2);
    this.horde.spawnMonster("shield_guard", px + 7.8, pz - 3.2, hpM, 0.2);
    this.horde.spawnMonster("ember_imp", px - 3.8, pz + 3.0, hpM, 0.2);
    this.horde.spawnMonster("ember_imp", px + 3.8, pz + 2.8, hpM, 0.2);
    this.pushHud();
  }

  debugTestBestiaryMechanics(): {
    shieldLightDmg: number;
    shieldThunderDmg: number;
    emberBlastDealtDmg: boolean;
    wraithTelegraphed: boolean;
    toadFired: boolean;
  } {
    this.horde.reset();
    this.director.reset("terrace");
    this.arts.reset("qiankun_disc");
    this.player.reset("sword_mind", 1, computeCultivationBonuses());
    this.horde.critRate = 0;
    this.horde.schoolDmgMult = { sword: 1, array: 1, thunder: 1, fire: 1 };
    this.player.hp = 999;
    const combatCb = this.buildCombatCb();

    // 1. shield_guard 40% mitigation vs thunder bypass
    const si = this.horde.spawnMonster("shield_guard", 8, 8, 4.0, 0.2);
    const hp0 = this.horde.monsters[si].hp;
    this.horde.damageMonster(si, 50, "sword", 0, 0, this.handleKill);
    const shieldLightDmg = Math.round((hp0 - this.horde.monsters[si].hp) * 10) / 10;
    const hp1 = this.horde.monsters[si].hp;
    this.horde.damageMonster(si, 50, "thunder", 0, 0, this.handleKill);
    const shieldThunderDmg = Math.round((hp1 - this.horde.monsters[si].hp) * 10) / 10;

    // 2. ember_imp volatile death ripple
    const ei = this.horde.spawnMonster("ember_imp", -8, -8, 0.5, 0.2);
    const ni = this.horde.spawnMonster("wolf", -8.8, -8, 3.0, 0.2);
    const wolfHp0 = this.horde.monsters[ni].hp;
    this.horde.damageMonster(ei, 999, "sword", 0, 0, this.handleKill);
    this.arts.update(0.016, this.elapsed, this.player, this.horde, combatCb);
    const emberBlastDealtDmg = this.horde.monsters[ni].hp < wolfHp0;

    // 3. sword_wraith telegraph & 4. frost_toad spit
    const wi = this.horde.spawnMonster("sword_wraith", 4.5, 0, 4.0, 0.2);
    this.horde.monsters[wi].aiTimer = 0.01;
    const ti = this.horde.spawnMonster("frost_toad", 0, -10.5, 4.0, 0.2);
    this.horde.monsters[ti].aiTimer = 0.01;
    const proj0 = this.director.enemyProjectiles.length;
    this.horde.update(0.05, 0, 0, false, 6, 5, () => {}, () => {}, this.handleKill, () => {}, () => {});
    const wraithTelegraphed = this.horde.monsters[wi].lungeState === "telegraph";
    const toadFired = this.director.enemyProjectiles.length > proj0;

    this.damageStats.clear();
    this.counterHits = 0;
    this.elitesKilled = 0;
    this.applyCultivationSnapshot();

    return { shieldLightDmg, shieldThunderDmg, emberBlastDealtDmg, wraithTelegraphed, toadFired };
  }

  debugSpawnEncounter(offsetX = 2, offsetZ = 0): void {
    this.director.spawnEncounterShrine(this.player.x + offsetX, this.player.z + offsetZ);
    this.pushHud();
  }

  debugSetPlayerPos(x: number, z: number): void {
    const resolved = this.worldMap.resolveCollision(x, z, 0.72);
    if (this.worldMap.isTown) {
      this.player.x = resolved.x;
      this.player.z = resolved.z;
    } else {
      const onPier = this.worldMap.isOnWalkablePlatform(resolved.x, resolved.z);
      const p = clampPointToStage(resolved.x, resolved.z, this.player.stageRimStyle, 2.5, this.worldMap.hasCoastalBay, onPier);
      this.player.x = p.x;
      this.player.z = p.z;
    }
    this.player.y = this.worldMap.getTerrainHeight(this.player.x, this.player.z) + (this.player.swordFlight ? 0.65 : 0);
    this.worldMap.updateRegion(this.player.x, this.player.z);
    this.pushHud();
  }

  debugMaxFusionPair(fusionId: FusionId): void {
    if (this.mode === "menu" || this.mode === "town" || this.mode === "victory" || this.mode === "defeat") {
      this.startNewRun();
    }
    this.mode = "playing";
    if (fusionId === "cyan_lotus_song") {
      this.arts.mainLevel = 5;
      this.arts.passives.set("sword_heart", 5);
    } else if (fusionId === "starry_array") {
      this.arts.subArts.set("bagua_seal", 5);
      this.arts.passives.set("qiankun_mind", 5);
    } else if (fusionId === "divine_thunder_edict") {
      this.arts.subArts.set("purple_palm_thunder", 5);
      this.arts.passives.set("thunder_scripture", 5);
    } else if (fusionId === "ten_thousand_swords") {
      this.arts.subArts.set("sword_rain", 5);
      this.arts.passives.set("breath_harmony", 5);
    } else if (fusionId === "thunder_prison") {
      this.arts.subArts.set("thunder_pond", 5);
      this.arts.passives.set("wind_step", 5);
    } else if (fusionId === "karma_lotus_fire") {
      this.arts.subArts.set("cinnabar_talisman", 5);
      this.arts.passives.set("green_gourd", 5);
    }
    this.openLevelUp(true);
  }

  debugFinishBoss(): void {
    if (this.director.tribulation.active && this.director.tribulation.bossKind !== "none") {
      this.director.damageBoss(this.director.tribulation.bossHp + 999999, this.buildDirectorCb());
      this.pushHud();
    }
  }

  debugTriggerPlayerHit(damage: number): void {
    this.player.invulnTimer = 0;
    this.player.dashTimer = 0;
    this.handlePlayerHit(damage);
    this.pushHud();
  }

  debugDefeatPlayer(): void {
    this.revivesLeft = 0;
    this.player.hp = 0;
    this.finishRun("defeat");
  }

  debugFillAllSlots(): string[] {
    this.arts.subArts.clear();
    this.arts.subArts.set("shadow_split", 1);
    this.arts.subArts.set("bagua_seal", 1);
    this.arts.subArts.set("purple_palm_thunder", 1);
    this.arts.passives.clear();
    this.arts.passives.set("sword_heart", 1);
    this.arts.passives.set("qiankun_mind", 1);
    this.arts.passives.set("thunder_scripture", 1);
    const choices = this.arts.buildUpgradeChoices(false);
    return choices.map((c) => c.slotLabel);
  }

  debugTeleportToFirstZone(): boolean {
    const zObj = this.director.zones[0];
    if (!zObj) return false;
    this.player.x = zObj.x;
    this.player.z = zObj.z;
    return true;
  }

  debugGiveCloseRangeBuild(): void {
    this.arts.subArts.clear();
    this.arts.subArts.set("twin_orbit", 3);
    this.arts.subArts.set("purple_palm_thunder", 3);
    this.arts.subArts.set("samadhi_ring", 3);
  }

  debugTriggerVfxShowcase(
    scene: "cleave_lotus" | "ten_thousand_swords" | "karma_meteor" | "thunder_starry"
  ): void {
    this.xp = 0;
    this.player.hp = 999;
    this.player.maxHp = 999;
    const cb = this.buildCombatCb();
    const px = this.player.x;
    const pz = this.player.z;

    if (scene === "cleave_lotus") {
      this.arts.reset("taibai_sword");
      this.arts.mainLevel = 5;
      this.arts.subArts.set("shadow_split", 4);
      this.arts.subArts.set("twin_orbit", 3);
      this.arts.fusions.add("cyan_lotus_song");
      this.debugSpawnHorde(95);
      this.player.grantFullIntent();
      this.arts.triggerUnsheatheCleave(true, px, pz, -0.35, this.player, this.horde, cb);
      // Add 2 sweeping crescent sword waves mid-flight
      for (const ang of [-0.6, 0.25]) {
        this.arts.projectiles.push({
          active: true,
          kind: "sword_arc",
          x: px + Math.cos(ang) * 4.5,
          z: pz + Math.sin(ang) * 4.5,
          vx: Math.cos(ang) * 14,
          vz: Math.sin(ang) * 14,
          radius: 2.1,
          life: 0.65,
          maxLife: 0.8,
          damage: 45,
          angle: ang,
          color: "#43BCB6",
          pierce: 12,
          hitIds: new Set<number>(),
        });
      }
      this.sceneMgr.triggerCinemaClimax(0.38, 0.85);
    } else if (scene === "ten_thousand_swords") {
      this.arts.reset("taibai_sword");
      this.arts.mainLevel = 5;
      this.arts.subArts.set("sword_rain", 5);
      this.arts.subArts.set("willow_wind", 4);
      this.arts.fusions.add("ten_thousand_swords");
      this.debugSpawnHorde(110);
      this.sceneMgr.triggerCinemaClimax(0.36, 0.85);
      const cx = px + 1.5;
      const cz = pz - 3.2;
      this.arts.spawnSkySword(cx, cz, 27, 0.04, -0.05, 0.3, 5.6, 0, 0.18, 1.05, 0.38, 285, 12.5, "#E8C858", true);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        this.arts.spawnSkySword(
          cx + Math.cos(a) * 6.5,
          cz + Math.sin(a) * 6.5,
          22,
          Math.sin(a) * 0.14,
          -Math.cos(a) * 0.14,
          a,
          1.68,
          0,
          0.16,
          0.95,
          0.32,
          95,
          4.5,
          k % 2 === 0 ? "#8CE0DA" : "#DEC058",
          false
        );
      }
      // Fast-forward sky swords just past impact so colossal sword is embedded with shock ring
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.4;
        this.arts.spawnSkySword(px + Math.cos(a) * 9.8, pz + Math.sin(a) * 7.2, 20, 0.12, -0.1, a, 1.32, 0, 0.15, 0.8, 0.3, 55, 2.8, "#6FC0BA", false);
      }
      this.arts.spawnBloomLotus(3, cx, 0.16, cz, 11.8, 0.9, "#E8C858", 1.2);
      for (const ang of [-2.4, 0.45]) {
        this.arts.projectiles.push({
          active: true,
          kind: "willow_wheel",
          x: px + Math.cos(ang) * 5.2,
          z: pz + Math.sin(ang) * 5.2,
          vx: Math.cos(ang) * 14,
          vz: Math.sin(ang) * 14,
          radius: 1.9,
          life: 1.2,
          maxLife: 1.6,
          damage: 45,
          angle: ang,
          color: "#49CFC9",
          pierce: 99,
          hitIds: new Set<number>(),
        });
      }
    } else if (scene === "karma_meteor") {
      this.arts.reset("fire_furnace");
      this.arts.mainLevel = 5;
      this.arts.subArts.set("meteor_ember", 5);
      this.arts.subArts.set("cinnabar_talisman", 5);
      this.arts.subArts.set("samadhi_ring", 4);
      this.arts.fusions.add("karma_lotus_fire");
      this.debugSpawnHorde(100);
      this.sceneMgr.triggerCinemaClimax(0.28, 0.8);
      // Mark nearby enemies with yellow cinnabar paper talismans
      let tagged = 0;
      for (let i = 0; i < this.horde.monsters.length && tagged < 12; i++) {
        const m = this.horde.monsters[i];
        if (!m.active || m.dissolve > 0) continue;
        if (Math.hypot(m.x - px, m.z - pz) < 12) {
          m.maxHp = Math.max(m.maxHp, 5000);
          m.hp = m.maxHp;
          m.talismanTimer = 0.72;
          m.talismanDmg = 85;
          tagged += 1;
        }
      }
      // Blooming vermilion karma fire lotuses across the battlefield
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.3;
        this.arts.spawnBloomLotus(1, px + Math.cos(a) * 6.2, 0.14, pz + Math.sin(a) * 4.8, 3.8, 1.4, "#D8432E", 1.0);
      }
      // Samadhi fire wave ring
      this.arts.spawnBloomLotus(2, px, 0.18, pz, 8.6, 0.85, "#E04A2A", 1.2);
      // Falling flaming comet meteors + 1 impact rising fire plume
      this.arts.spawnMeteor(px - 10.5, 22, pz - 6.0, px - 3.5, pz - 1.5, 4.4, 90, true);
      this.arts.spawnMeteor(px + 2.0, 22, pz - 9.0, px + 7.2, pz - 2.2, 4.2, 90, true);
      this.arts.spawnMeteor(px - 4.0, 22, pz + 1.0, px + 2.5, pz + 4.0, 4.4, 90, true);
      this.arts.meteors[0].age = 0.08;
      this.arts.meteors[1].age = 0.11;
      this.arts.meteors[2].age = 0.32;
      this.arts.meteors[2].impactDone = true;
      // Visible tossed blazing fire pills
      for (const ang of [-0.5, 2.5]) {
        this.arts.projectiles.push({
          active: true,
          kind: "fire_orb_toss",
          x: px + Math.cos(ang) * 3.8,
          z: pz + Math.sin(ang) * 3.8,
          vx: Math.cos(ang) * 18,
          vz: Math.sin(ang) * 18,
          radius: 4.0,
          life: 0.14,
          maxLife: 0.24,
          damage: 50,
          angle: ang,
          color: "#E04A2A",
          pierce: 999,
          hitIds: new Set<number>(),
        });
      }
    } else if (scene === "thunder_starry") {
      this.arts.reset("purple_seal");
      this.arts.mainLevel = 5;
      this.arts.subArts.set("bagua_seal", 5);
      this.arts.subArts.set("heaven_needle", 4);
      this.arts.subArts.set("thunder_pond", 4);
      this.arts.fusions.add("starry_array");
      this.arts.fusions.add("divine_thunder_edict");
      this.arts.fusions.add("thunder_prison");
      this.debugSpawnHorde(100);
      this.player.state = "meditating";
      this.player.stillTimer = 1.0;
      this.player.meditateProgress = 1.0;
      this.sceneMgr.triggerCinemaClimax(0.32, 0.85);
      // Bagua pillars linked by gilt energy ropes
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const bx = px + Math.cos(a) * 6.8;
        const bz = pz + Math.sin(a) * 5.6;
        this.arts.pillarPositions.push({ x: bx, z: bz, life: 3.0, maxLife: 3.0 });
        this.arts.hazards.push({
          active: true,
          kind: "array_pillar",
          x: bx,
          z: bz,
          radius: 3.4,
          timer: 0.4,
          duration: 3.0,
          triggered: true,
          damage: 45,
          color: "#C59B27",
        });
      }
      // Adjacent thunder ponds linked by crackling violet electric fences
      const ponds = [
        [px - 4.2, pz + 3.2],
        [px + 3.6, pz + 3.4],
        [px - 0.5, pz - 4.8],
      ];
      for (const [qx, qz] of ponds) {
        this.arts.hazards.push({
          active: true,
          kind: "thunder_pond",
          x: qx,
          z: qz,
          radius: 4.2,
          timer: 0.5,
          duration: 3.6,
          triggered: true,
          damage: 40,
          color: "#6C56AE",
        });
      }
      // Rotating violet thunder mark magatamas overhead
      let marked = 0;
      for (let i = 0; i < this.horde.monsters.length && marked < 10; i++) {
        const m = this.horde.monsters[i];
        if (!m.active || m.dissolve > 0) continue;
        if (Math.hypot(m.x - px, m.z - pz) < 12) {
          m.maxHp = Math.max(m.maxHp, 5000);
          m.hp = m.maxHp;
          m.thunderMarks = (marked % 2) + 1;
          m.thunderDecay = 5.0;
          marked += 1;
        }
      }
      // Towering forked divine lightning column + ground cracks + starry kill links
      this.arts.lightningBolts.push({
        x1: px + 4.8,
        y1: 26,
        z1: pz - 3.6,
        x2: px + 4.2,
        y2: 0.35,
        z2: pz - 3.0,
        color: "#C8B8FF",
        life: 0.85,
        maxLife: 0.85,
        width: 1.2,
        isDivine: true,
        hasForks: true,
      });
      this.arts.spawnBloomLotus(4, px + 4.2, 0.16, pz - 3.0, 5.4, 0.9, "#C8B8FF", 0.8);
      this.arts.spawnStarLink(px - 6.0, pz - 2.0, px, pz, 0.8);
      this.arts.spawnStarLink(px + 4.2, pz - 3.0, px, pz, 0.8);
      // Purple lightning spears mid-flight
      for (const ang of [-1.2, 0.55, 2.2]) {
        this.arts.projectiles.push({
          active: true,
          kind: "thunder_bolt_shot",
          x: px + Math.cos(ang) * 4.5,
          z: pz + Math.sin(ang) * 4.5,
          vx: Math.cos(ang) * 20,
          vz: Math.sin(ang) * 20,
          radius: 1.2,
          life: 0.7,
          maxLife: 0.9,
          damage: 50,
          angle: ang,
          color: "#9A7EF0",
          pierce: 2,
          hitIds: new Set<number>(),
        });
      }
    }
    this.pushHud();
  }

  debugSetPlayerLevel(level: number, triggerBurst = true): void {
    this.level = Math.max(1, Math.floor(level));
    this.save.snapshot.playerLevel = this.level;
    this.xp = 0;
    this.xpNeeded = rpgXpForLevel(this.level);
    this.applyCultivationSnapshot();
    const tierIncreased = this.syncPlayerForm(0, true);
    if (triggerBurst) {
      this.triggerAscensionVfx(
        tierIncreased || this.player.formTier >= 2,
        tierIncreased ? this.player.formName : undefined
      );
    } else {
      this.levelUpBurstTimer = 0;
      this.player.levelUpBurst = 0;
      if (this.noticeText.startsWith("法相蜕变")) {
        this.noticeTimer = 0;
      }
    }
    this.pushHud();
  }

  debugSetRpgProfile(opts: {
    level?: number;
    realmIndex?: number;
    unlockAllChapters?: boolean;
    grantAllArts?: boolean;
    grantAllTreasures?: boolean;
    grantSampleGear?: boolean;
  }): void {
    this.save.debugSetRpgProfile(opts);
    this.applyCultivationSnapshot();
    this.arts.applyRpgLoadout(this.save.snapshot);
    this.level = this.save.snapshot.playerLevel;
    this.xp = this.save.snapshot.playerXp;
    this.xpNeeded = rpgXpForLevel(this.level);
    this.syncPlayerForm(0, true);
    this.pushHud();
  }

  debugDropSampleLoot(): void {
    const px = this.player.x;
    const pz = this.player.z;
    const lv = this.director.targetEnemyLevel;
    const samples: Array<{ rarity: "spirit" | "treasure" | "epic" | "immortal" | "divine"; dx: number; dz: number; kind: "equip" | "tome" | "treasure" | "pills" }> = [
      { rarity: "divine", dx: -3.8, dz: -2.4, kind: "equip" },
      { rarity: "immortal", dx: 3.6, dz: -2.8, kind: "equip" },
      { rarity: "epic", dx: -5.2, dz: 1.5, kind: "tome" },
      { rarity: "treasure", dx: 4.8, dz: 1.4, kind: "pills" },
      { rarity: "spirit", dx: 0.2, dz: 3.8, kind: "equip" },
    ];
    for (const s of samples) {
      if (s.kind === "equip") {
        const it = generateEquipmentDrop(lv, 1.4, { guaranteedMin: s.rarity });
        const meta = EQUIP_RARITY_META[it.rarity];
        this.loot.spawnGroundLoot({
          x: px + s.dx,
          z: pz + s.dz,
          kind: "equip",
          rarity: it.rarity,
          label: `【${meta.name}】${it.name}`,
          colorHex: meta.color,
          equipItem: it,
        });
      } else if (s.kind === "tome") {
        this.loot.spawnGroundLoot({
          x: px + s.dx,
          z: pz + s.dz,
          kind: "tome",
          rarity: "epic",
          label: "【秘籍】万剑归流",
          colorHex: "#9A6BFF",
          artId: "sword_rain",
        });
      } else if (s.kind === "pills") {
        this.loot.spawnGroundLoot({
          x: px + s.dx,
          z: pz + s.dz,
          kind: "pills",
          rarity: "immortal",
          label: "破境丹 ×2",
          colorHex: "#F0B840",
          amount: 2,
        });
      }
    }
    this.pushHud();
  }

  debugSetSwordFlight(active: boolean): boolean {
    return this.toggleSwordFlight(active);
  }

  debugExploreCave(caveId: string): boolean {
    return this.exploreCave(caveId);
  }

  debugTeleportToRegion(regionId: string): boolean {
    const reg = this.worldMap.regions.find((r) => r.id === regionId);
    if (!reg) return false;
    return this.teleportToMapPoint(reg.x, reg.z, reg.name);
  }
}
