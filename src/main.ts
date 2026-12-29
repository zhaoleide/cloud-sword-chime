import * as THREE from "three";
import { GameEngine } from "./core/GameEngine";
import type {
  ArtId,
  CameraPitchMode,
  CavePanelTab,
  DifficultyId,
  FusionId,
  HudSnapshot,
  MeridianId,
  NpcId,
  SecretRealmId,
  StageId,
} from "./types";
import { BambooSlipModal } from "./ui/BambooSlipModal";
import { CaveAbodeMenu } from "./ui/CaveAbodeMenu";
import { DialogueModal } from "./ui/DialogueModal";
import { HudOverlay } from "./ui/HudOverlay";
import { PauseScrollModal } from "./ui/PauseScrollModal";
import { TouchControls } from "./ui/TouchControls";
import { VerdictScrollModal } from "./ui/VerdictScrollModal";
import "./ui/styles.css";

declare global {
  interface Window {
    advanceTime?: (ms: number) => void;
    render_game_to_text?: () => string;
    __cloudSwordDebug?: {
      start: () => void;
      setKey: (code: string, pressed: boolean) => void;
      jumpStage: (stage: "foundation" | "core" | "nascent" | "dragon") => void;
      spawnHorde: (count: number) => void;
      spawnArchetypes: () => void;
      spawnNewBestiary: () => void;
      testBestiaryMechanics: () => {
        shieldLightDmg: number;
        shieldThunderDmg: number;
        emberBlastDealtDmg: boolean;
        wraithTelegraphed: boolean;
        toadFired: boolean;
      };
      spawnEncounter: (offsetX?: number, offsetZ?: number) => void;
      setPlayerPos: (x: number, z: number) => void;
      maxFusionPair: (id: FusionId) => void;
      addSouls: (n: number) => void;
      grantFullIntent: () => void;
      damageBossToZero: () => void;
      killPlayer: () => void;
      setPlayerHp: (hp: number) => void;
      triggerBorrowThunder: () => void;
      unlockStage: (id: StageId) => boolean;
      selectStage: (id: StageId) => void;
      selectMainArt: (id: ArtId) => void;
      fillAllSlots: () => string[];
      teleportToFirstZone: () => boolean;
      giveCloseRangeBuild: () => void;
      triggerVfxShowcase: (scene: "cleave_lotus" | "ten_thousand_swords" | "karma_meteor" | "thunder_starry") => void;
      upgradeMeridian: (id: MeridianId) => boolean;
      resetMeridians: () => number;
      rerollChoices: () => boolean;
      triggerPlayerHit: (damage: number) => void;
      setPlayerLevel: (level: number, triggerBurst?: boolean) => void;
      // v5.0 Xianxia Action-RPG hooks
      setDifficulty: (diff: DifficultyId) => void;
      startCampaign: (stageId?: StageId) => void;
      startSecretRealm: (secretId?: SecretRealmId) => void;
      startTribulation: () => boolean;
      summonBoss: (force?: boolean) => boolean;
      extractRun: () => void;
      castTreasure: (slotIdx: 0 | 1) => boolean;
      setCaveTab: (tab: CavePanelTab, sub?: "meridians" | "roots" | "records") => void;
      setRpgProfile: (opts: {
        level?: number;
        realmIndex?: number;
        unlockAllChapters?: boolean;
        grantAllArts?: boolean;
        grantAllTreasures?: boolean;
        grantSampleGear?: boolean;
      }) => void;
      dropSampleLoot: () => void;
      // v6.0 Town, NPCs, Quests, Camera & Map hooks
      enterTown: (openPanel?: boolean, tab?: CavePanelTab) => void;
      openTownPanel: (tab?: CavePanelTab) => void;
      closeTownPanel: () => void;
      interactNpc: (id: NpcId) => void;
      closeDialogue: () => void;
      claimQuest: () => boolean;
      setCameraPitch: (mode: CameraPitchMode) => void;
      setCameraZoom: (zoom: number) => void;
      toggleFullMap: (force?: boolean) => void;
      openChest: (id: string) => boolean;
      smashBreakablesInRadius: (x: number, z: number, radius: number) => number;
      // v7.0 grand world hooks
      setSwordFlight: (active: boolean) => boolean;
      exploreCave: (caveId: string) => boolean;
      teleportToRegion: (regionId: string) => boolean;
    };
  }
}

async function loadInkTexture(loader: THREE.TextureLoader, url: string): Promise<THREE.Texture> {
  const tex = await loader.loadAsync(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  return tex;
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const uiRoot = document.getElementById("ui-root") as HTMLDivElement;

  const loader = new THREE.TextureLoader();
  const [
    immortal,
    immortalTier1,
    immortalTier2,
    immortalTier3,
    immortalTier4,
    crow,
    wolf,
    golem,
    fox,
    imp,
    wraith,
    mantis,
    toad,
    bronze,
    warden,
    dragon,
    swordDemon,
    innerDemon,
    bambooSpirit,
    frostSerpent,
    pine,
    bambooTex,
    swordsTex,
    frostTex,
    lavaSpireTex,
    boneBannerTex,
    demonMonolithTex,
    lotusPavilionTex,
    jadePalaceTex,
    starPillarTex,
    thunderHalberdTex,
    chaosSwordTex,
    immortalMeditate,
    immortalCleave,
    ancientSword,
    brushSlash,
  ] = await Promise.all([
    loadInkTexture(loader, "./assets/immortal.png"),
    loadInkTexture(loader, "./assets/immortal-tier1.png"),
    loadInkTexture(loader, "./assets/immortal-tier2.png"),
    loadInkTexture(loader, "./assets/immortal-tier3.png"),
    loadInkTexture(loader, "./assets/immortal-tier4.png"),
    loadInkTexture(loader, "./assets/monster-crow.png"),
    loadInkTexture(loader, "./assets/monster-wolf.png"),
    loadInkTexture(loader, "./assets/monster-golem.png"),
    loadInkTexture(loader, "./assets/monster-fox.png"),
    loadInkTexture(loader, "./assets/monster-imp.png"),
    loadInkTexture(loader, "./assets/monster-wraith.png"),
    loadInkTexture(loader, "./assets/monster-mantis.png"),
    loadInkTexture(loader, "./assets/monster-toad.png"),
    loadInkTexture(loader, "./assets/monster-bronze.png"),
    loadInkTexture(loader, "./assets/monster-warden.png"),
    loadInkTexture(loader, "./assets/boss-dragon.png"),
    loadInkTexture(loader, "./assets/boss-sword-demon.png"),
    loadInkTexture(loader, "./assets/boss-inner-demon.png"),
    loadInkTexture(loader, "./assets/boss-bamboo-spirit.png"),
    loadInkTexture(loader, "./assets/boss-frost-serpent.png"),
    loadInkTexture(loader, "./assets/scenery-pine.png"),
    loadInkTexture(loader, "./assets/scenery-bamboo.png"),
    loadInkTexture(loader, "./assets/scenery-swords.png"),
    loadInkTexture(loader, "./assets/scenery-frost.png"),
    loadInkTexture(loader, "./assets/scenery-lava-spire.png"),
    loadInkTexture(loader, "./assets/scenery-bone-banner.png"),
    loadInkTexture(loader, "./assets/scenery-demon-monolith.png"),
    loadInkTexture(loader, "./assets/scenery-lotus-pavilion.png"),
    loadInkTexture(loader, "./assets/scenery-jade-palace.png"),
    loadInkTexture(loader, "./assets/scenery-star-pillar.png"),
    loadInkTexture(loader, "./assets/scenery-thunder-halberd.png"),
    loadInkTexture(loader, "./assets/scenery-chaos-sword.png"),
    loadInkTexture(loader, "./assets/immortal-meditate.png"),
    loadInkTexture(loader, "./assets/immortal-cleave.png"),
    loadInkTexture(loader, "./assets/vfx-ancient-sword.png"),
    loadInkTexture(loader, "./assets/vfx-brush-slash.png"),
  ]);

  let engineRef: GameEngine | null = null;

  const hud = new HudOverlay(
    () => engineRef?.toggleMute(),
    () => engineRef?.togglePause(),
    {
      onCastTreasure: (idx) => engineRef?.castTreasure(idx),
      onSummonBoss: () => engineRef?.summonChapterBoss(),
      onExtract: () => engineRef?.extractRun(),
      onOpenTownTab: (tab) => engineRef?.openTownPanel(tab),
      onCycleCameraPitch: () => engineRef?.cycleCameraPitch(),
      onCycleQualityPreset: () => engineRef?.cycleQualityPreset(),
      onInteract: () => engineRef?.interactNearest(),
      onClaimQuest: () => engineRef?.claimActiveQuest(),
      onOpenQuestTarget: () => engineRef?.goToQuestTarget(),
      onToggleFullMap: () => engineRef?.toggleFullMap(),
      onTownMapNpcClick: (id) => engineRef?.interactNpc(id),
      onTownMapPortalClick: () => engineRef?.openTownPanel("campaign"),
      onToggleSwordFlight: () => engineRef?.toggleSwordFlight(),
      onMapTeleport: (x, z, label) => engineRef?.teleportToMapPoint(x, z, label),
    }
  );
  const bamboo = new BambooSlipModal(
    (idx) => engineRef?.selectChoice(idx),
    () => engineRef?.rerollChoices()
  );
  const pauseModal = new PauseScrollModal({
    onResume: () => engineRef?.togglePause(),
    onToggleMute: () => engineRef?.toggleMute(),
    onRetry: () => engineRef?.startNewRun(),
    onMenu: () => engineRef?.enterTown(false),
    onSetDifficulty: (diff) => engineRef?.setDifficulty(diff),
    onExtract: () => engineRef?.extractRun(),
    onSetCameraPitch: (mode) => engineRef?.setCameraPitch(mode),
  });
  const cave = new CaveAbodeMenu({
    onStart: () => engineRef?.startNewRun(),
    onStartCampaign: (stageId) => engineRef?.startCampaignRun(stageId),
    onStartSecretRealm: (id) => engineRef?.startSecretRealmRun(id),
    onStartTribulation: () => engineRef?.startTribulationRun(),
    onSetRunMode: (m) => engineRef?.setRunMode(m),
    onSelectStage: (id) => engineRef?.selectStage(id),
    onUnlockStage: (id) => engineRef?.unlockStage(id),
    onSelectSecretRealm: (id) => engineRef?.selectSecretRealm(id),
    onSetSecretRealmTier: (tier) => engineRef?.setSecretRealmTier(tier),
    onSetDifficulty: (diff) => engineRef?.setDifficulty(diff),
    onEquipItem: (uid) => engineRef?.equipItem(uid),
    onEquipBestAll: () => engineRef?.equipBestAll(),
    onSalvageItem: (uid) => engineRef?.salvageItem(uid),
    onSalvageBulk: (maxR) => engineRef?.salvageByMaxRarity(maxR),
    onSetAutoSalvage: (r) => engineRef?.setAutoSalvage(r),
    onEnhanceSlot: (slot) => engineRef?.enhanceSlot(slot),
    onReforgeSlot: (slot) => engineRef?.reforgeEquippedSlot(slot),
    onLearnArt: (id) => engineRef?.learnOrUnlockArt(id),
    onUpgradeArt: (id) => engineRef?.upgradeArt(id),
    onToggleEquipArt: (id) => engineRef?.toggleEquipArt(id),
    onRefineTreasure: (id) => engineRef?.refineTreasure(id),
    onEquipTreasure: (id, idx) => engineRef?.equipTreasure(id, idx),
    onPillBreakthrough: () => engineRef?.pillBreakthroughRealm(),
    onSelectMainArt: (id) => engineRef?.selectMainArt(id),
    onSelectRoot: (id) => engineRef?.selectRoot(id),
    onUpgradeRoot: (id) => engineRef?.upgradeRoot(id),
    onUpgradeMeridian: (id) => engineRef?.upgradeMeridian(id),
    onResetMeridians: () => engineRef?.resetMeridians(),
    onRelicAction: (id) => engineRef?.relicAction(id),
    onExportSave: () => engineRef?.exportSaveCode() ?? "",
    onImportSave: (code) => engineRef?.importSaveCode(code) ?? false,
    onCloseToTown: () => engineRef?.closeTownPanel(),
  });
  const dialogueModal = new DialogueModal({
    onClose: () => engineRef?.closeDialogue(),
    onOpenCaveTab: (tab) => engineRef?.openTownPanel(tab),
    onClaimQuest: () => engineRef?.claimActiveQuest(),
    onGoQuestTarget: () => engineRef?.goToQuestTarget(),
  });
  const verdict = new VerdictScrollModal(
    () => engineRef?.startNewRun(),
    () => engineRef?.enterTown(false),
    () => engineRef?.startNextChapter()
  );
  const touch = new TouchControls(
    () => engineRef?.queueDash(),
    (idx) => engineRef?.castTreasure(idx)
  );

  uiRoot.appendChild(hud.root);
  uiRoot.appendChild(touch.root);
  uiRoot.appendChild(bamboo.root);
  uiRoot.appendChild(pauseModal.root);
  uiRoot.appendChild(cave.root);
  uiRoot.appendChild(dialogueModal.root);
  uiRoot.appendChild(verdict.root);

  const handleHudUpdate = (snap: HudSnapshot) => {
    hud.render(snap);
    touch.setVisible(
      snap.mode === "playing" ||
        (snap.mode === "town" && !snap.townPanelOpen && !snap.activeDialogue && !snap.fullMapOpen)
    );
    bamboo.render(snap);
    pauseModal.render(snap);
    if (engineRef) {
      const showCave = snap.mode === "menu" || (snap.mode === "town" && Boolean(snap.townPanelOpen));
      cave.render(showCave, engineRef.save.snapshot, snap.mode === "town");
    }
    dialogueModal.render(snap.activeDialogue ?? null);
    verdict.render(snap);
  };

  const engine = new GameEngine(
    canvas,
    {
      immortal,
      immortalTiers: [immortal, immortalTier1, immortalTier2, immortalTier3, immortalTier4],
      immortalMeditate,
      immortalCleave,
      ancientSword,
      brushSlash,
      crow,
      wolf,
      golem,
      fox,
      imp,
      wraith,
      mantis,
      toad,
      bronze,
      warden,
      dragon,
      swordDemon,
      innerDemon,
      bambooSpirit,
      frostSerpent,
      pine,
      bamboo: bambooTex,
      swords: swordsTex,
      frost: frostTex,
      lava_spire: lavaSpireTex,
      bone_banner: boneBannerTex,
      demon_monolith: demonMonolithTex,
      lotus_pavilion: lotusPavilionTex,
      jade_palace: jadePalaceTex,
      star_pillar: starPillarTex,
      thunder_halberd: thunderHalberdTex,
      chaos_sword: chaosSwordTex,
    },
    { onHudUpdate: handleHudUpdate }
  );
  engineRef = engine;
  engine.onTownTabChange = (tab) => cave.setTab(tab);
  uiRoot.insertBefore(engine.combatText.canvas, uiRoot.firstChild);
  engine.start();

  // Deterministic automation hooks
  window.advanceTime = (ms: number) => {
    const fixedDt = 1 / 60;
    const steps = Math.max(1, Math.round(ms / (1000 / 60)));
    for (let i = 0; i < steps; i++) {
      if (engineRef) {
        engineRef.touchMoveX = touch.moveX;
        engineRef.touchMoveZ = touch.moveZ;
      }
      engine.step(fixedDt);
    }
    engine.pushHud();
    engine.renderFrame();
  };

  // Keep touch input synced inside real rAF loop (cleaned up on pagehide)
  let syncRafId = 0;
  const syncTouch = () => {
    if (engineRef) {
      engineRef.touchMoveX = touch.moveX;
      engineRef.touchMoveZ = touch.moveZ;
    }
    syncRafId = window.requestAnimationFrame(syncTouch);
  };
  syncRafId = window.requestAnimationFrame(syncTouch);
  window.addEventListener("pagehide", () => {
    window.cancelAnimationFrame(syncRafId);
    touch.dispose();
    engine.dispose();
  });

  window.render_game_to_text = () => JSON.stringify(engine.getDebugState());

  window.__cloudSwordDebug = {
    start: () => engine.startNewRun(),
    setKey: (code, pressed) => engine.setKeyVirtual(code, pressed),
    jumpStage: (stage) => engine.debugJumpStage(stage),
    spawnHorde: (count) => engine.debugSpawnHorde(count),
    spawnArchetypes: () => engine.debugSpawnArchetypes(),
    spawnNewBestiary: () => engine.debugSpawnNewBestiary(),
    testBestiaryMechanics: () => engine.debugTestBestiaryMechanics(),
    spawnEncounter: (offsetX, offsetZ) => engine.debugSpawnEncounter(offsetX, offsetZ),
    setPlayerPos: (x, z) => engine.debugSetPlayerPos(x, z),
    maxFusionPair: (id) => engine.debugMaxFusionPair(id),
    addSouls: (n) => {
      engine.save.addSouls(n);
      engine.pushHud();
    },
    grantFullIntent: () => {
      engine.player.grantFullIntent();
      engine.pushHud();
    },
    damageBossToZero: () => engine.debugFinishBoss(),
    killPlayer: () => engine.debugDefeatPlayer(),
    setPlayerHp: (hp) => {
      engine.player.maxHp = Math.max(engine.player.maxHp, hp);
      engine.player.hp = hp;
      engine.pushHud();
    },
    triggerBorrowThunder: () => {
      engine.player.grantFullIntent();
      engine.pushHud();
    },
    unlockStage: (id) => {
      engine.save.unlockStage(id, 0);
      engine.selectStage(id);
      return true;
    },
    selectStage: (id) => engine.selectStage(id),
    selectMainArt: (id) => engine.selectMainArt(id),
    fillAllSlots: () => engine.debugFillAllSlots(),
    teleportToFirstZone: () => engine.debugTeleportToFirstZone(),
    giveCloseRangeBuild: () => engine.debugGiveCloseRangeBuild(),
    triggerVfxShowcase: (scene) => engine.debugTriggerVfxShowcase(scene),
    upgradeMeridian: (id) => engine.upgradeMeridian(id),
    resetMeridians: () => engine.resetMeridians(),
    rerollChoices: () => engine.rerollChoices(),
    triggerPlayerHit: (damage) => engine.debugTriggerPlayerHit(damage),
    setPlayerLevel: (level, triggerBurst = true) => engine.debugSetPlayerLevel(level, triggerBurst),
    setDifficulty: (diff) => engine.setDifficulty(diff),
    startCampaign: (stageId) => engine.startCampaignRun(stageId),
    startSecretRealm: (secretId) => engine.startSecretRealmRun(secretId),
    startTribulation: () => engine.startTribulationRun(),
    summonBoss: (force = false) => engine.summonChapterBoss(force),
    extractRun: () => engine.extractRun(),
    castTreasure: (idx) => engine.castTreasure(idx),
    setCaveTab: (tab, sub) => {
      if (engine.mode === "town") engine.openTownPanel(tab);
      cave.setTab(tab, sub);
    },
    setRpgProfile: (opts) => engine.debugSetRpgProfile(opts),
    dropSampleLoot: () => engine.debugDropSampleLoot(),
    // v6.0 hooks
    enterTown: (openPanel = false, tab) => engine.enterTown(openPanel, tab),
    openTownPanel: (tab) => engine.openTownPanel(tab),
    closeTownPanel: () => engine.closeTownPanel(),
    interactNpc: (id) => engine.interactNpc(id),
    closeDialogue: () => engine.closeDialogue(),
    claimQuest: () => engine.claimActiveQuest(),
    setCameraPitch: (mode) => engine.setCameraPitch(mode),
    setCameraZoom: (zoom) => engine.setCameraZoom(zoom),
    toggleFullMap: (force) => engine.toggleFullMap(force),
    openChest: (id) => engine.openChest(id),
    smashBreakablesInRadius: (x, z, radius) => engine.smashBreakablesInRadius(x, z, radius),
    // v7.0 grand world hooks
    setSwordFlight: (active) => engine.debugSetSwordFlight(active),
    exploreCave: (caveId) => engine.debugExploreCave(caveId),
    teleportToRegion: (regionId) => engine.debugTeleportToRegion(regionId),
  };
}

bootstrap().catch((err) => {
  console.error("Failed to initialize 《云深剑鸣》:", err);
});
