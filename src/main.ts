import * as THREE from "three";
import { GameEngine } from "./core/GameEngine";
import type { ArtId, FusionId, HudSnapshot, MeridianId, StageId } from "./types";
import { BambooSlipModal } from "./ui/BambooSlipModal";
import { CaveAbodeMenu } from "./ui/CaveAbodeMenu";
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
    () => engineRef?.togglePause()
  );
  const bamboo = new BambooSlipModal(
    (idx) => engineRef?.selectChoice(idx),
    () => engineRef?.rerollChoices()
  );
  const pauseModal = new PauseScrollModal({
    onResume: () => engineRef?.togglePause(),
    onToggleMute: () => engineRef?.toggleMute(),
    onRetry: () => engineRef?.startNewRun(),
    onMenu: () => engineRef?.returnToMenu(),
  });
  const cave = new CaveAbodeMenu({
    onStart: () => engineRef?.startNewRun(),
    onSelectStage: (id) => engineRef?.selectStage(id),
    onUnlockStage: (id) => engineRef?.unlockStage(id),
    onSelectMainArt: (id) => engineRef?.selectMainArt(id),
    onSelectRoot: (id) => engineRef?.selectRoot(id),
    onUpgradeRoot: (id) => engineRef?.upgradeRoot(id),
    onUpgradeMeridian: (id) => engineRef?.upgradeMeridian(id),
    onResetMeridians: () => engineRef?.resetMeridians(),
    onRelicAction: (id) => engineRef?.relicAction(id),
    onSetCalamity: (lv) => engineRef?.setCalamityLevel(lv),
    onSetPace: (m) => engineRef?.setPaceMode(m),
  });
  const verdict = new VerdictScrollModal(
    () => engineRef?.startNewRun(),
    () => engineRef?.returnToMenu()
  );
  const touch = new TouchControls(() => engineRef?.queueDash());

  uiRoot.appendChild(hud.root);
  uiRoot.appendChild(touch.root);
  uiRoot.appendChild(bamboo.root);
  uiRoot.appendChild(pauseModal.root);
  uiRoot.appendChild(cave.root);
  uiRoot.appendChild(verdict.root);

  const handleHudUpdate = (snap: HudSnapshot) => {
    hud.render(snap);
    touch.setVisible(snap.mode === "playing");
    bamboo.render(snap);
    pauseModal.render(snap);
    if (engineRef) {
      cave.render(snap.mode === "menu", engineRef.save.snapshot);
    }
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
  uiRoot.insertBefore(engine.combatText.canvas, uiRoot.firstChild);
  cave.render(true, engine.save.snapshot);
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
      engine.player.hp = Math.min(engine.player.maxHp, hp);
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
  };
}

bootstrap().catch((err) => {
  console.error("Failed to initialize 《云深剑鸣》:", err);
});
