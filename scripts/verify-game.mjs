import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "output", "verify");
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = Number(process.env.VERIFY_PORT || 8036);
const URL = `http://127.0.0.1:${PORT}/`;

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

function findLocalChromium() {
  if (process.platform === "darwin") {
    const candidates = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
    const pwCache = path.join(process.env.HOME || "", "Library", "Caches", "ms-playwright");
    if (fs.existsSync(pwCache)) {
      const entries = fs.readdirSync(pwCache).sort().reverse();
      for (const dir of entries) {
        if (dir.startsWith("chromium_headless_shell-")) {
          const p = path.join(pwCache, dir, "chrome-headless-shell-mac-arm64", "chrome-headless-shell");
          if (fs.existsSync(p)) candidates.unshift(p);
        } else if (dir.startsWith("chromium-")) {
          const p = path.join(
            pwCache,
            dir,
            "chrome-mac-arm64",
            "Google Chrome for Testing.app",
            "Contents",
            "MacOS",
            "Google Chrome for Testing"
          );
          if (fs.existsSync(p)) candidates.unshift(p);
        }
      }
    }
    return candidates.find((p) => fs.existsSync(p));
  }

  const candidates = [];
  try {
    const pwExec = chromium.executablePath();
    if (pwExec) candidates.push(pwExec);
  } catch {
    // ignore and fall back to system browsers
  }
  candidates.push(
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  );
  return candidates.find((p) => fs.existsSync(p));
}

async function launchBrowser() {
  const executablePath = findLocalChromium();
  const candidates =
    process.platform === "darwin"
      ? [
          ["--use-gl=angle", "--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"],
          ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
        ]
      : [
          [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
          ],
        ];
  let lastErr = null;
  for (const args of candidates) {
    try {
      return await chromium.launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
        args,
      });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function main() {
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const server = spawn(
    process.execPath,
    [viteBin, "preview", "--port", String(PORT), "--host", "127.0.0.1", "--strictPort"],
    { cwd: ROOT, stdio: "ignore" }
  );

  const errors = [];
  let browser = null;

  try {
    await waitForServer(URL);
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
    });
    page.on("pageerror", (err) => {
      errors.push(`pageerror: ${String(err)}`);
    });

    await page.goto(URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.advanceTime?.(400));

    // ====== 1. v6.0 Cloud-Deep Town Hub, Camera, NPC Dialogue, Tab World Map (No Fog), + v5.0 RPG Flow ======
    const s0 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(s0.mode === "town", `Expected initial town mode, got ${s0.mode}`);
    assert(s0.v6?.inTown === true, `Expected v6.inTown === true, got ${s0.v6?.inTown}`);
    assert(s0.v6?.activeQuestId === "q01_mortal_oath", `Expected q01_mortal_oath, got ${s0.v6?.activeQuestId}`);
    assert(s0.v6?.explorationPct === undefined, `Fog-of-war explorationPct should be removed!`);
    assert(s0.arenaRadius === 185, `Expected town arenaRadius === 185, got ${s0.arenaRadius}`);
    assert((s0.v6?.obstaclesCount ?? 0) >= 55, `Expected town obstaclesCount >= 55, got ${s0.v6?.obstaclesCount}`);
    assert((s0.v6?.platformsCount ?? 0) >= 8, `Expected town platformsCount >= 8, got ${s0.v6?.platformsCount}`);
    assert((s0.v7?.cavesTotal ?? 0) >= 1, `Expected town cavesTotal >= 1, got ${s0.v7?.cavesTotal}`);
    assert((s0.v7?.waterfallsCount ?? 0) >= 2, `Expected town waterfallsCount >= 2, got ${s0.v7?.waterfallsCount}`);
    assert(s0.v7?.oceanEnabled === true, `Expected oceanEnabled === true, got ${s0.v7?.oceanEnabled}`);
    assert((s0.v7?.buildingsCount ?? 0) >= 25, `Expected town buildingsCount >= 25, got ${s0.v7?.buildingsCount}`);
    assert(s0.unlockedStagesCount === 1, `Expected only Ch.1 terrace unlocked at Lv.1, got ${s0.unlockedStagesCount}`);
    assert(s0.v5?.playerLevel === 1, `Expected playerLevel=1, got ${s0.v5?.playerLevel}`);
    assert(s0.v5?.rpgRealmName === "凡胎境", `Expected 凡胎境, got ${s0.v5?.rpgRealmName}`);
    assert(s0.v5?.equippedCount === 2, `Expected 2 starter gear items, got ${s0.v5?.equippedCount}`);
    assert(s0.v5?.equippedTreasures?.[0] === "sword_box", `Expected sword_box in slot E, got ${JSON.stringify(s0.v5?.equippedTreasures)}`);

    // Verify 3-tier camera pitch switching (KeyV) + zoom persistence
    await page.keyboard.press("KeyV");
    await page.waitForTimeout(60);
    const sPitch1 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sPitch1.v6?.cameraPitchMode === "diablo", `Expected diablo pitch after KeyV, got ${sPitch1.v6?.cameraPitchMode}`);
    await page.keyboard.press("KeyV");
    await page.waitForTimeout(60);
    const sPitch2 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sPitch2.v6?.cameraPitchMode === "tactical", `Expected tactical pitch after 2nd KeyV, got ${sPitch2.v6?.cameraPitchMode}`);
    await page.keyboard.press("KeyV");
    await page.waitForTimeout(60);
    await page.evaluate(() => window.__cloudSwordDebug.setCameraZoom(1.18));
    await page.waitForTimeout(40);
    const sZoom = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(Math.abs((sZoom.v6?.cameraZoom ?? 0) - 1.18) < 0.02, `Expected cameraZoom=1.18, got ${sZoom.v6?.cameraZoom}`);
    await page.evaluate(() => window.__cloudSwordDebug.setCameraZoom(1.0));

    // Verify elevated North Portal Dais & solid forge collision inside town
    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(0, -25.5));
    await page.evaluate(() => window.advanceTime?.(100));
    const sTownDais = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert((sTownDais.v6?.playerY ?? 0) >= 0.85, `Expected playerY >= 0.85 on town portal dais, got ${sTownDais.v6?.playerY}`);

    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(-23.5, -2.0));
    await page.evaluate(() => window.advanceTime?.(60));
    const sForgePush = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    const forgeDist = Math.hypot(sForgePush.player.x - -23.5, sForgePush.player.z - -2.0);
    assert(forgeDist >= 2.2, `Expected player pushed outside forge obstacle (>=2.2u), got ${forgeDist.toFixed(2)}`);

    // Verify town NE coastal pier walk-out over ocean bay
    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(104, -96));
    await page.evaluate(() => window.advanceTime?.(100));
    const sTownPier = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    const townPierDist = Math.hypot(sTownPier.player.x, sTownPier.player.z);
    assert((sTownPier.v6?.playerY ?? 0) >= 0.65, `Expected playerY >= 0.65 on town NE pier, got ${sTownPier.v6?.playerY}`);
    assert(townPierDist >= 135, `Expected town NE pier walk-out radius >= 135, got ${townPierDist.toFixed(2)}`);

    // Verify town secret cave exploration
    const townCaveOk = await page.evaluate(() => window.__cloudSwordDebug.exploreCave("cave_town_grotto"));
    await page.waitForTimeout(60);
    const sTownCave = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(townCaveOk === true && (sTownCave.v7?.cavesExplored ?? 0) >= 1, `Expected town cave explored >= 1, got ${JSON.stringify(sTownCave.v7)}`);

    // Verify sword flight toggle via KeyC
    await page.keyboard.press("KeyC");
    await page.waitForTimeout(60);
    const sFlightOn = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sFlightOn.v7?.swordFlight === true, `Expected swordFlight === true after KeyC, got ${sFlightOn.v7?.swordFlight}`);
    await page.keyboard.press("KeyC");
    await page.waitForTimeout(60);
    const sFlightOff = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sFlightOff.v7?.swordFlight === false, `Expected swordFlight === false after 2nd KeyC, got ${sFlightOff.v7?.swordFlight}`);

    // Verify Tab Full Ink World Map (and zero Fog of War copy)
    await page.keyboard.press("Tab");
    await page.waitForTimeout(100);
    assert(await page.locator(".full-map-overlay").isVisible(), ".full-map-overlay not visible on Tab");
    const mapHeaderTxt = await page.locator("[data-fullmap-title]").textContent();
    assert(!mapHeaderTxt?.includes("迷雾") && !mapHeaderTxt?.includes("探索度"), `Unexpected fog copy in full map: ${mapHeaderTxt}`);
    await page.keyboard.press("Tab");
    await page.waitForTimeout(80);

    // Verify Elder Xuanji NPC dialogue modal + Escape close
    await page.evaluate(() => window.__cloudSwordDebug.interactNpc("elder_xuanji"));
    await page.waitForTimeout(100);
    assert(await page.locator(".dialogue-scroll").isVisible(), ".dialogue-scroll not visible for elder_xuanji");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    assert(!(await page.locator(".dialogue-scroll").isVisible()), ".dialogue-scroll did not close on Escape");

    // Open Cave Abode overlay from Town Quick-Access bar
    await page.click('[data-town-tab="campaign"]');
    await page.waitForTimeout(120);
    assert(await page.locator("[data-close-to-town]").isVisible(), "[data-close-to-town] button missing in town Cave overlay");

    // 5-tier global difficulty switch in Cave Abode
    await page.click('[data-set-diff="hard"]');
    await page.waitForTimeout(80);
    const sDiffHard = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sDiffHard.v5?.difficulty === "hard", `Expected difficulty=hard, got ${sDiffHard.v5?.difficulty}`);
    await page.click('[data-set-diff="normal"]');
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(OUT_DIR, "01-cave-abode-v6.png") });

    // CSC5 save export/import round-trip
    await page.click("[data-toggle-save-drawer]");
    await page.click("[data-export-save]");
    await page.waitForTimeout(80);
    const exportedCode = await page.inputValue("[data-save-textarea]");
    assert(exportedCode.startsWith("CSC5:"), `Expected CSC5: save code, got ${exportedCode.slice(0, 20)}`);
    await page.click("[data-import-save]");
    await page.waitForTimeout(80);
    await page.click("[data-toggle-save-drawer]");

    // Enter Secret Realm: 万妖血池 (beast_blood_pool) Tier 1
    await page.click('[data-tab="secret_realms"]');
    await page.click('[data-secret-tier="1"]');
    await page.waitForTimeout(80);
    await page.click('[data-launch-secret="beast_blood_pool"]');
    await page.waitForTimeout(150);
    const sSecretStart = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sSecretStart.v5?.runKind === "secret_realm", `Expected runKind=secret_realm, got ${sSecretStart.v5?.runKind}`);
    assert(sSecretStart.v6?.activeSecretTheme === "beast_blood_pool", `Expected beast_blood_pool secret theme, got ${sSecretStart.v6?.activeSecretTheme}`);

    // Real-time XP leveling inside combat (no modal interruption!)
    await page.evaluate(() => {
      window.__cloudSwordDebug.setPlayerHp(9999);
      window.__cloudSwordDebug.spawnHorde(65);
    });
    for (let i = 0; i < 16; i++) {
      await page.evaluate(() => window.advanceTime?.(300));
    }
    const sSecretLv = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sSecretLv.mode === "playing", `Expected uninterrupted playing mode during secret realm leveling, got ${sSecretLv.mode}`);
    assert(sSecretLv.v5?.playerLevel >= 2, `Expected real-time level-up to Lv.2+, got ${sSecretLv.v5?.playerLevel}`);

    // Drop 3D loot pillars & cast E Magic Treasure
    await page.evaluate(() => {
      window.__cloudSwordDebug.dropSampleLoot();
      window.advanceTime?.(120);
    });
    const sLoot = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert((sLoot.v5?.groundLootCount ?? 0) >= 4, `Expected >=4 ground loot pillars, got ${sLoot.v5?.groundLootCount}`);
    await page.evaluate(() => {
      window.__cloudSwordDebug.castTreasure(0);
      window.advanceTime?.(120);
    });
    const sTreasure = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sTreasure.vfx?.skySwords > 0, `Expected skySwords > 0 after casting sword_box, got ${JSON.stringify(sTreasure.vfx)}`);
    assert((sTreasure.v5?.treasureCooldowns?.[0] ?? 0) > 0, `Expected treasure E cooldown > 0, got ${JSON.stringify(sTreasure.v5?.treasureCooldowns)}`);

    // Pause Scroll live difficulty switching & loot bar
    await page.keyboard.press("KeyP");
    await page.waitForTimeout(100);
    assert(await page.locator(".pause-loot-bar").isVisible(), ".pause-loot-bar not visible");
    await page.click('[data-pause-diff="nightmare"]');
    await page.waitForTimeout(60);
    assert(JSON.parse(await page.evaluate(() => window.render_game_to_text())).v5?.difficulty === "nightmare", "In-run difficulty switch to nightmare failed");
    await page.click('[data-pause-diff="normal"]');
    await page.click("[data-pause-resume]");
    await page.waitForTimeout(60);

    // Extract from Secret Realm with full loot retention
    await page.click("[data-hud-extract]");
    await page.waitForTimeout(140);
    const sExtract = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sExtract.mode === "victory", `Expected victory mode on extract, got ${sExtract.mode}`);
    assert(await page.locator(".verdict-scroll").isVisible(), ".verdict-scroll not visible after extract");
    await page.click("[data-menu]");
    await page.waitForTimeout(150);

    // Verify opening Cave Abode from town for equipment forge, equip-best & bulk salvage
    await page.evaluate(() => {
      window.__cloudSwordDebug.addSouls(1200);
      window.__cloudSwordDebug.setCaveTab("equipment");
    });
    await page.waitForTimeout(100);
    await page.click("[data-equip-best]");
    await page.waitForTimeout(80);
    await page.click('[data-enhance-slot="weapon"]');
    await page.waitForTimeout(80);
    if ((await page.locator('[data-salvage-bulk="common"]').count()) > 0) {
      await page.click('[data-salvage-bulk="common"]');
    }
    await page.screenshot({ path: path.join(OUT_DIR, "02-equipment-forge-v6.png") });

    // Skills tab: upgrade taibai_sword
    await page.click('[data-tab="skills"]');
    await page.waitForTimeout(80);
    if (await page.locator('[data-upgrade-art="taibai_sword"]:not([disabled])').count()) {
      await page.click('[data-upgrade-art="taibai_sword"]');
      await page.waitForTimeout(80);
    }

    // Campaign Ch.1 First-Clear + Breakables + Chest + Elevated Platform + Quest Claim!
    await page.evaluate(() => {
      window.__cloudSwordDebug.startCampaign("terrace");
      window.__cloudSwordDebug.setPlayerHp(9999);
      window.__cloudSwordDebug.setPlayerPos(0, -56);
    });
    await page.evaluate(() => window.advanceTime?.(100));
    const sPlat = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert((sPlat.v6?.playerY ?? 0) >= 1.0, `Expected playerY >= 1.0 on North Boss Sanctum, got ${sPlat.v6?.playerY}`);
    assert(sPlat.arenaRadius === 420, `Expected expedition arenaRadius === 420, got ${sPlat.arenaRadius}`);
    assert((sPlat.v6?.obstaclesCount ?? 0) >= 95, `Expected expedition obstaclesCount >= 95, got ${sPlat.v6?.obstaclesCount}`);
    assert((sPlat.v6?.platformsCount ?? 0) >= 10, `Expected expedition platformsCount >= 10, got ${sPlat.v6?.platformsCount}`);
    assert(sPlat.v7?.cavesTotal === 3, `Expected expedition cavesTotal === 3, got ${sPlat.v7?.cavesTotal}`);
    assert((sPlat.v6?.chestsTotal ?? 0) >= 7, `Expected expedition chestsTotal >= 7, got ${sPlat.v6?.chestsTotal}`);
    assert((sPlat.v6?.breakablesTotal ?? 0) >= 36, `Expected expedition breakablesTotal >= 36, got ${sPlat.v6?.breakablesTotal}`);
    assert((sPlat.v7?.regionsCount ?? 0) >= 8, `Expected expedition regionsCount >= 8, got ${sPlat.v7?.regionsCount}`);
    assert((sPlat.v7?.waterfallsCount ?? 0) >= 2, `Expected expedition waterfallsCount >= 2, got ${sPlat.v7?.waterfallsCount}`);
    assert((sPlat.v7?.buildingsCount ?? 0) >= 40, `Expected expedition buildingsCount >= 40, got ${sPlat.v7?.buildingsCount}`);
    assert(sPlat.v7?.layoutArchetype === "sect_sanctuary", `Expected terrace layoutArchetype sect_sanctuary, got ${sPlat.v7?.layoutArchetype}`);
    assert((sPlat.v7?.chapterStructuresCount ?? 0) >= 4, `Expected terrace chapterStructuresCount >= 4, got ${sPlat.v7?.chapterStructuresCount}`);
    const sExplore = await page.evaluate(() => {
      const broken = window.__cloudSwordDebug.smashBreakablesInRadius(0, -6, 22);
      const chestOk = window.__cloudSwordDebug.openChest("chest_approach_wood");
      const caveOk = window.__cloudSwordDebug.exploreCave("cave_nw_hoard");
      return { broken, chestOk, caveOk };
    });
    assert(sExplore.broken >= 3, `Expected >=3 breakables smashed, got ${sExplore.broken}`);
    assert(sExplore.chestOk === true, `Expected chest_approach_wood opened`);
    const sExpCave = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sExplore.caveOk === true && (sExpCave.v7?.cavesExplored ?? 0) >= 1, `Expected expedition cave_nw_hoard explored >= 1, got ${JSON.stringify(sExpCave.v7)}`);
    const tpPierOk = await page.evaluate(() => window.__cloudSwordDebug.teleportToRegion("reg_ne_pier"));
    await page.evaluate(() => window.advanceTime?.(60));
    const sTpPier = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    const tpPierDist = Math.hypot(sTpPier.player.x, sTpPier.player.z);
    assert(tpPierOk === true && tpPierDist > 250, `Expected teleportToRegion(reg_ne_pier) dist > 250, got ${tpPierDist.toFixed(2)}`);

    await page.evaluate(() => {
      window.__cloudSwordDebug.summonBoss(true);
    });
    await page.evaluate(() => window.advanceTime?.(100));
    await page.evaluate(() => {
      window.__cloudSwordDebug.damageBossToZero();
      window.advanceTime?.(200);
    });
    const sCh1Win = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sCh1Win.mode === "victory", `Expected victory on Ch.1 boss defeat, got ${sCh1Win.mode}`);
    assert(await page.locator(".verdict-first-clear").isVisible(), ".verdict-first-clear banner missing on Ch.1 first clear");
    assert(await page.locator("[data-next-chapter]").isVisible(), "[data-next-chapter] button missing on Ch.1 clear");
    assert(sCh1Win.v5?.clearedChaptersCount >= 1, `Expected clearedChaptersCount >= 1, got ${sCh1Win.v5?.clearedChaptersCount}`);
    assert(sCh1Win.unlockedStagesCount >= 2, `Expected Ch.2 unlocked (>=2), got ${sCh1Win.unlockedStagesCount}`);
    await page.click("[data-menu]");
    await page.waitForTimeout(150);

    // Turn in completed q01_mortal_oath at Elder Xuanji inside Cloud-Deep Town!
    await page.evaluate(() => window.__cloudSwordDebug.interactNpc("elder_xuanji"));
    await page.waitForTimeout(100);
    assert(await page.locator("[data-claim-quest]").isVisible(), "[data-claim-quest] missing when q01 is complete");
    await page.click("[data-claim-quest]");
    await page.waitForTimeout(100);
    const sQuestAfter = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sQuestAfter.v6?.activeQuestId === "q02_terrace_dragon", `Expected q02_terrace_dragon after claim, got ${sQuestAfter.v6?.activeQuestId}`);
    assert((sQuestAfter.v6?.questCompletedCount ?? 0) >= 1, `Expected questCompletedCount >= 1, got ${sQuestAfter.v6?.questCompletedCount}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);

    // Distinct Secret Realm Theme check: jade_alchemy vs beast_blood_pool
    await page.evaluate(() => window.__cloudSwordDebug.startSecretRealm("jade_alchemy"));
    await page.evaluate(() => window.advanceTime?.(100));
    const sJade = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sJade.v6?.activeSecretTheme === "jade_alchemy", `Expected jade_alchemy theme, got ${sJade.v6?.activeSecretTheme}`);
    await page.evaluate(() => window.__cloudSwordDebug.enterTown(true, "treasures"));
    await page.waitForTimeout(100);

    // Equip newly unlocked devour_gourd to slot Q
    await page.click('[data-tab="treasures"]');
    await page.waitForTimeout(100);
    await page.click('[data-equip-treasure="devour_gourd:1"]');
    await page.waitForTimeout(80);
    const sTrEq = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sTrEq.v5?.equippedTreasures?.[1] === "devour_gourd", `Expected devour_gourd in slot Q, got ${JSON.stringify(sTrEq.v5?.equippedTreasures)}`);

    // Realm Tribulation Breakthrough: Lv.5 凡胎境 -> 炼气境 (rpgRealmIndex 0 -> 1)
    await page.evaluate(() => {
      window.__cloudSwordDebug.setRpgProfile({ level: 5, realmIndex: 0 });
    });
    await page.waitForTimeout(100);
    assert(await page.locator("[data-start-tribulation]").isVisible(), "[data-start-tribulation] missing at realm level cap");
    await page.click("[data-start-tribulation]");
    await page.evaluate(() => window.advanceTime?.(100));
    await page.evaluate(() => {
      window.__cloudSwordDebug.damageBossToZero();
      window.advanceTime?.(200);
    });
    const sTribWin = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sTribWin.v5?.rpgRealmIndex === 1, `Expected rpgRealmIndex=1 (炼气境) after tribulation, got ${sTribWin.v5?.rpgRealmIndex}`);
    await page.click("[data-menu]");
    await page.waitForTimeout(120);

    // Reset to clean Lv.1 baseline for deterministic Sections 2–7 regression assertions
    await page.evaluate(() => localStorage.clear());
    await page.goto(URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.advanceTime?.(200));

    // ====== 2. Hit-Feel Verification (P0): Non-lethal streaks, stagger & peak cleave shot ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.selectStage("terrace");
      window.__cloudSwordDebug.selectMainArt("taibai_sword");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnHorde(115);
    });
    await page.evaluate(() => window.advanceTime?.(450));
    await page.evaluate(() => {
      window.__cloudSwordDebug.grantFullIntent();
      window.__cloudSwordDebug.setKey("KeyD", true);
      window.__cloudSwordDebug.setKey("Space", true);
    });
    await page.evaluate(() => window.advanceTime?.(60));
    const sHit = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sHit.hitStreaksActive >= 4, `Expected >=4 active directional hitStreaks on cleave, got ${sHit.hitStreaksActive}`);
    assert(sHit.v4?.playerActionPose === "cleave", `Expected playerActionPose === cleave, got ${sHit.v4?.playerActionPose}`);
    assert((sHit.v4?.dynamicLights ?? 0) >= 2, `Expected >=2 dynamicLights on cleave, got ${sHit.v4?.dynamicLights}`);
    assert((sHit.v4?.combatPopups ?? 0) > 0, `Expected combatPopups > 0 on cleave, got ${sHit.v4?.combatPopups}`);
    await page.screenshot({ path: path.join(OUT_DIR, "03-hit-feel-cleave.png") });
    await page.evaluate(() => {
      window.__cloudSwordDebug.setKey("KeyD", false);
      window.__cloudSwordDebug.setKey("Space", false);
    });

    // Verify all 4 main weapons kill enemies
    let maxBisected = 0;
    for (const w of ["qiankun_disc", "purple_seal", "fire_furnace", "taibai_sword"]) {
      await page.evaluate((wid) => {
        window.__cloudSwordDebug.selectMainArt(wid);
        window.__cloudSwordDebug.start();
        window.__cloudSwordDebug.setPlayerHp(999);
        window.__cloudSwordDebug.spawnHorde(38);
      }, w);
      for (let step = 0; step < 7; step++) {
        await page.evaluate(() => window.advanceTime?.(450));
        const st = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
        if (st.mode === "levelup" || st.mode === "encounter") await page.keyboard.press("Digit1");
      }
      const res = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      assert(res.mainArtId === w && res.totalKills > 0, `Weapon ${w} failed to kill (kills=${res.totalKills})`);
      maxBisected = Math.max(maxBisected, res.v4?.bisectedKills ?? 0);
    }
    assert(maxBisected > 0, `Expected bisectedKills > 0 across weapon combat loop, got ${maxBisected}`);

    // ====== 3. Monster Archetypes (ink_archer shoots, lunge_wolf telegraphs, banner_monk alive) ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.selectStage("terrace");
      window.__cloudSwordDebug.selectMainArt("qiankun_disc");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnArchetypes();
    });
    let sawProjectile = false;
    let sawTelegraph = false;
    for (let i = 0; i < 40; i++) {
      await page.evaluate(() => window.advanceTime?.(100));
      const st = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (st.mode === "levelup" || st.mode === "encounter") await page.keyboard.press("Digit1");
      if (st.enemyProjectiles > 0) sawProjectile = true;
      if (st.archetypes.telegraphed > 0) sawTelegraph = true;
      if (sawProjectile && sawTelegraph) break;
    }
    assert(sawProjectile, "ink_archer failed to shoot enemy projectile");
    assert(sawTelegraph, "lunge_wolf failed to enter telegraph state");

    // ====== 3b. Dedicated Bestiary Showcase (all 6 brand-new Song-Yuan sprites!) ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.selectStage("terrace");
      window.__cloudSwordDebug.selectMainArt("taibai_sword");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnNewBestiary();
    });
    await page.evaluate(() => window.advanceTime?.(180));
    const sBestiary = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(
      sBestiary.archetypes.ink_archer > 0 &&
        sBestiary.archetypes.bamboo_mantis > 0 &&
        sBestiary.archetypes.sword_wraith > 0 &&
        sBestiary.archetypes.frost_toad > 0 &&
        sBestiary.archetypes.shield_guard > 0 &&
        sBestiary.archetypes.ember_imp > 0,
      `Missing new bestiary species in showcase: ${JSON.stringify(sBestiary.archetypes)}`
    );
    await page.screenshot({ path: path.join(OUT_DIR, "09-new-monsters-bestiary.png") });

    // Functional checks for new unique mechanics (shield mitigation, ember death ripple, wraith telegraph, toad spit)
    const mech = await page.evaluate(() => window.__cloudSwordDebug.testBestiaryMechanics());
    assert(
      mech.shieldLightDmg > 0 && mech.shieldLightDmg < mech.shieldThunderDmg * 0.75,
      `shield_guard failed to mitigate light non-thunder dmg: ${JSON.stringify(mech)}`
    );
    assert(mech.emberBlastDealtDmg, `ember_imp death blast failed to hurt neighbor: ${JSON.stringify(mech)}`);
    assert(mech.wraithTelegraphed, `sword_wraith failed to telegraph lunge: ${JSON.stringify(mech)}`);
    assert(mech.toadFired, `frost_toad failed to spit frost orb: ${JSON.stringify(mech)}`);

    // ====== 4. Stage-Exclusive Final Bosses + Bespoke Weapon Visuals + Daoist Encounter ======
    // 4a. Bamboo + Qiankun Disc + Bamboo Spirit Boss
    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("bamboo");
      window.__cloudSwordDebug.selectMainArt("qiankun_disc");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnHorde(40);
      window.__cloudSwordDebug.jumpStage("dragon");
    });
    await page.evaluate(() => window.advanceTime?.(1400));
    let sBamboo = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    if (sBamboo.mode === "levelup") {
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(200));
      sBamboo = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    }
    assert(sBamboo.tribulation.bossKind === "bamboo_spirit", `Expected bamboo_spirit boss, got ${sBamboo.tribulation.bossKind}`);
    await page.screenshot({ path: path.join(OUT_DIR, "04-bamboo-disc-spirit.png") });

    // 4b. Sword Tomb + Purple Seal unblurred combat shot + Daoist Encounter modal
    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("sword_tomb");
      window.__cloudSwordDebug.selectMainArt("purple_seal");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnHorde(40);
    });
    await page.evaluate(() => window.advanceTime?.(950));
    await page.screenshot({ path: path.join(OUT_DIR, "05b-tomb-seal-combat.png") });
    await page.evaluate(() => {
      window.__cloudSwordDebug.spawnEncounter();
      window.__cloudSwordDebug.setKey("KeyD", true);
    });
    await page.evaluate(() => window.advanceTime?.(380));
    await page.evaluate(() => window.__cloudSwordDebug.setKey("KeyD", false));
    const sEnc = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sEnc.mode === "encounter", `Expected encounter mode after entering shrine, got ${sEnc.mode}`);
    await page.screenshot({ path: path.join(OUT_DIR, "05-tomb-seal-encounter.png") });
    await page.keyboard.press("Digit2"); // Pick 古碑拓印 (+18% runDamageBonus)
    await page.evaluate(() => window.advanceTime?.(200));
    const sPostEnc = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sPostEnc.mode === "playing" && sPostEnc.runDamageBonus >= 0.17, `Encounter buff failed: ${JSON.stringify(sPostEnc)}`);

    // Verify Sword Colossus boss on sword_tomb
    await page.evaluate(() => window.__cloudSwordDebug.jumpStage("dragon"));
    await page.evaluate(() => window.advanceTime?.(400));
    const sTombBoss = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sTombBoss.tribulation.bossKind === "sword_colossus", `Expected sword_colossus, got ${sTombBoss.tribulation.bossKind}`);

    // 4c. Frost Abyss + Fire Furnace + Frost Serpent Boss + Close-range Boss Damage + Clock Lock
    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("frost_abyss");
      window.__cloudSwordDebug.selectMainArt("fire_furnace");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(99999);
      window.__cloudSwordDebug.giveCloseRangeBuild();
      window.__cloudSwordDebug.spawnHorde(40);
      window.__cloudSwordDebug.jumpStage("dragon");
    });
    const tLockedStart = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    const bossHp0 = tLockedStart.tribulation.bossHp;
    const elapsed0 = tLockedStart.elapsed;
    await page.evaluate(() => window.advanceTime?.(1800));
    let sFrost = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    if (sFrost.mode === "levelup") {
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(200));
      sFrost = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    }
    // Drain any popped level-ups before unobstructed frost_abyss shot!
    for (let k = 0; k < 25; k++) {
      sFrost = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sFrost.mode === "levelup" || sFrost.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(30));
      } else {
        break;
      }
    }
    assert(sFrost.mode === "playing", `Expected playing mode for 06 shot, got ${sFrost.mode}`);
    assert(sFrost.tribulation.bossKind === "frost_serpent", `Expected frost_serpent, got ${sFrost.tribulation.bossKind}`);
    assert(sFrost.elapsed === elapsed0, `Boss realm clock NOT locked! ${elapsed0} -> ${sFrost.elapsed}`);
    assert(sFrost.tribulation.bossHp < bossHp0, `Close-range build failed to damage boss (${bossHp0} -> ${sFrost.tribulation.bossHp})`);
    // Wait out live-rAF XP pickups so the screenshot is captured cleanly with zero modal overlay
    let shot06Ok = false;
    for (let attempt = 0; attempt < 24; attempt++) {
      sFrost = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sFrost.mode === "levelup" || sFrost.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(40));
        continue;
      }
      await page.waitForTimeout(80);
      const sBefore = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sBefore.mode !== "playing") {
        if (sBefore.mode === "levelup" || sBefore.mode === "encounter") {
          await page.keyboard.press("Digit1");
          await page.evaluate(() => window.advanceTime?.(40));
        }
        continue;
      }
      await page.screenshot({ path: path.join(OUT_DIR, "06-frost-furnace-serpent.png") });
      const sAfter = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sAfter.mode === "playing") {
        shot06Ok = true;
        break;
      }
      if (sAfter.mode === "levelup" || sAfter.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(40));
      }
    }
    assert(shot06Ok, `Failed to capture unobstructed 06-frost-furnace-serpent.png (last mode=${sFrost.mode})`);

    // ====== 5. Slot Cap + New Fusion Progress Hint + 1000+ Horde + Primordial Dragon ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.selectStage("terrace");
      window.__cloudSwordDebug.selectMainArt("taibai_sword");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
    });
    const slotLabels = await page.evaluate(() => window.__cloudSwordDebug.fillAllSlots());
    assert(!slotLabels.includes("新悟神通") && !slotLabels.includes("新修心法"), `Slot cap violated: ${JSON.stringify(slotLabels)}`);

    await page.evaluate(() => window.__cloudSwordDebug.maxFusionPair("ten_thousand_swords"));
    await page.evaluate(() => window.advanceTime?.(60));
    // v5.0: Verify 8-slot HUD skill dock + 2 treasure slots + unblurred Bamboo loadout bar + SVG icons on all 3 choices
    const dockSlots = await page.locator(".hud-skill-dock .skill-slot").count();
    const dockTreasures = await page.locator(".hud-skill-dock .treasure-hud-slot").count();
    const dockSvgs = await page.locator(".hud-skill-dock svg.skill-seal-svg").count();
    assert(dockSlots === 8, `Expected 8 .hud-skill-dock slots (1+4+3), got ${dockSlots}`);
    assert(dockTreasures === 2, `Expected 2 .treasure-hud-slot slots (E/Q), got ${dockTreasures}`);
    assert(dockSvgs >= 5, `Expected >=5 SVG icons in .hud-skill-dock, got ${dockSvgs}`);
    assert(await page.locator(".bamboo-loadout-bar").isVisible(), ".bamboo-loadout-bar not visible on levelup");
    const bambooLoadoutSlots = await page.locator(".bamboo-loadout-bar .bamboo-slot").count();
    const bambooCards = await page.locator(".bamboo-card").count();
    const bambooCardSvgs = await page.locator(".bamboo-card svg.skill-seal-svg").count();
    assert(bambooLoadoutSlots === 7, `Expected 7 .bamboo-loadout-bar slots, got ${bambooLoadoutSlots}`);
    assert(bambooCards === 3 && bambooCardSvgs === 3, `Expected 3 cards with 3 SVG icons, got cards=${bambooCards} svgs=${bambooCardSvgs}`);
    await page.screenshot({ path: path.join(OUT_DIR, "23-levelup-icons-loadout.png") });
    await page.click('[data-choice-index="0"]');
    await page.evaluate(() => {
      window.__cloudSwordDebug.setDifficulty("divine_hell");
      window.__cloudSwordDebug.jumpStage("dragon");
      window.__cloudSwordDebug.spawnHorde(1350);
    });
    await page.evaluate(() => window.advanceTime?.(600));
    let sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    if (sDragon.mode === "levelup") {
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(150));
      sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    }
    await page.evaluate(() => window.__cloudSwordDebug.spawnHorde(350));
    for (let k = 0; k < 35; k++) {
      sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sDragon.mode === "levelup" || sDragon.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(35));
      } else {
        break;
      }
    }
    // Step cleanly while draining any popped level-up so lightning ribbons render in playing state
    for (let t = 0; t < 6; t++) {
      await page.evaluate(() => window.advanceTime?.(80));
      sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sDragon.mode === "levelup" || sDragon.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(35));
        sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      }
    }
    for (let k = 0; k < 20 && sDragon.mode !== "playing"; k++) {
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(20));
      sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    }
    assert(sDragon.mode === "playing", `Expected playing mode for 07 screenshot, got ${sDragon.mode}`);
    assert(sDragon.tribulation.bossKind === "primordial_dragon", "Missing primordial_dragon on terrace");
    assert(sDragon.activeMonsters >= 950, `Expected 950+ horde active, got ${sDragon.activeMonsters}`);
    assert(sDragon.drawCalls > 1 && sDragon.drawCalls < 80, `DrawCalls out of budget: ${sDragon.drawCalls}`);
    await page.screenshot({ path: path.join(OUT_DIR, "07-terrace-dragon-horde.png") });
    await page.evaluate(() => window.__cloudSwordDebug.setDifficulty("normal"));

    // ====== 5b. Grand 420u World Map, Bounds Clamp & Ink-Wash Compass Verification ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("terrace");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnEncounter();
    });
    await page.evaluate(() => window.advanceTime?.(60));
    const sMap0 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sMap0.arenaRadius === 420, `Expected arenaRadius === 420, got ${sMap0.arenaRadius}`);
    assert(sMap0.zones.length >= 5, `Expected >= 5 zones on grand terrace, got ${sMap0.zones.length}`);

    // Verify player moves cleanly far beyond legacy 140u arena into the outer grand world
    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(220, -180));
    await page.evaluate(() => window.advanceTime?.(100));
    const sMapMid = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(
      Math.hypot(sMapMid.player.x, sMapMid.player.z) > 250,
      `Expected player beyond 250u radius, got (${sMapMid.player.x}, ${sMapMid.player.z})`
    );
    const compassBox = await page.locator(".ink-compass-canvas").boundingBox();
    assert(compassBox && compassBox.width >= 96 && compassBox.height >= 96, `Ink compass missing or undersized: ${JSON.stringify(compassBox)}`);

    // Move to scenic mid-ring road with an encounter shrine clearly visible ~28u southeast on the compass
    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("terrace");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.setPlayerPos(42, -42);
      window.__cloudSwordDebug.spawnEncounter(28, 22);
      window.__cloudSwordDebug.spawnHorde(28);
    });
    let shot14Ok = false;
    let sMapShot = null;
    for (let attempt = 0; attempt < 20; attempt++) {
      await page.evaluate(() => window.advanceTime?.(120));
      sMapShot = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (sMapShot.mode === "levelup" || sMapShot.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(20));
        continue;
      }
      await page.screenshot({ path: path.join(OUT_DIR, "14-expanded-map-compass.png") });
      const after = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (after.mode === "playing") {
        sMapShot = after;
        shot14Ok = true;
        break;
      }
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(20));
    }
    assert(shot14Ok, `Failed to capture unobstructed 14-expanded-map-compass.png (last mode=${sMapShot?.mode})`);
    const compassTagText = await page.locator("[data-compass-tag]").textContent();
    assert(compassTagText?.includes("终南古观"), `Expected 终南古观 in compass tag, got ${compassTagText}`);
    assert(compassTagText?.includes("奇遇"), `Expected 奇遇 marker active in compass tag, got ${compassTagText}`);

    // Verify radial boundary clamp at 417.5u (ARENA_RADIUS 420 - margin 2.5, due East unaffected by SE bay)
    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(480, 0));
    await page.evaluate(() => window.advanceTime?.(40));
    const sMapClamp = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(
      sMapClamp.player.x <= 417.6 && sMapClamp.player.x >= 417.0,
      `Expected player clamped near 417.5, got (${sMapClamp.player.x}, ${sMapClamp.player.z})`
    );

    // Jump back into dragon finale with real multi-skill combat for Pause Scroll & Verdict Breakdown checks
    await page.evaluate(() => {
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.giveCloseRangeBuild();
      window.__cloudSwordDebug.jumpStage("dragon");
      window.__cloudSwordDebug.spawnHorde(55);
      window.__cloudSwordDebug.grantFullIntent();
      window.__cloudSwordDebug.setKey("KeyD", true);
      window.__cloudSwordDebug.setKey("Space", true);
    });
    for (let k = 0; k < 12; k++) {
      if (k === 2) {
        await page.evaluate(() => {
          window.__cloudSwordDebug.setKey("KeyD", false);
          window.__cloudSwordDebug.setKey("Space", false);
        });
      }
      await page.evaluate(() => window.advanceTime?.(160));
      const st = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      if (st.mode === "levelup" || st.mode === "encounter") {
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(25));
      }
    }
    await page.evaluate(() => {
      window.__cloudSwordDebug.setKey("KeyD", false);
      window.__cloudSwordDebug.setKey("Space", false);
    });
    let sPrePause = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    for (let k = 0; k < 10 && sPrePause.mode !== "playing"; k++) {
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(20));
      sPrePause = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    }
    assert(sPrePause.mode === "playing", `Expected playing before pause, got ${sPrePause.mode}`);
    assert(sPrePause.totalDamageDealt > 0, `Expected totalDamageDealt > 0, got ${sPrePause.totalDamageDealt}`);
    assert(sPrePause.skillStatsCount >= 2, `Expected skillStatsCount >= 2, got ${sPrePause.skillStatsCount}`);

    // v3.1: Pause Scroll Modal (禅歇观心 · 道途总览)
    await page.keyboard.press("KeyP");
    await page.waitForTimeout(100);
    const sPaused = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sPaused.mode === "paused", `Expected paused after KeyP, got ${sPaused.mode}`);
    assert(await page.locator(".pause-scroll").isVisible(), ".pause-scroll not visible when paused");
    const pauseRows = await page.locator(".pause-scroll .pause-slot-row").count();
    const pauseStats = await page.locator(".pause-scroll .skill-stat-row").count();
    const pauseSvgs = await page.locator(".pause-scroll svg.skill-seal-svg").count();
    assert(pauseRows >= 7, `Expected >=7 .pause-slot-row, got ${pauseRows}`);
    assert(pauseStats >= 2, `Expected >=2 .skill-stat-row in pause scroll, got ${pauseStats}`);
    assert(pauseSvgs >= 6, `Expected >=6 SVG icons in pause scroll, got ${pauseSvgs}`);
    await page.screenshot({ path: path.join(OUT_DIR, "24-pause-scroll-stats.png") });
    await page.click("[data-pause-resume]");
    await page.waitForTimeout(60);
    const sResumed = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sResumed.mode === "playing", `Expected playing after resume, got ${sResumed.mode}`);

    // Victory & Defeat + Verdict Scroll breakdown check
    await page.evaluate(() => window.__cloudSwordDebug.damageBossToZero());
    await page.evaluate(() => window.advanceTime?.(200));
    const sWin = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sWin.mode === "victory", `Expected victory, got ${sWin.mode}`);
    const verdictStats = await page.locator(".verdict-scroll .skill-stat-row").count();
    const verdictSvgs = await page.locator(".verdict-scroll svg.skill-seal-svg").count();
    assert(verdictStats >= 2, `Expected >=2 .skill-stat-row in verdict scroll, got ${verdictStats}`);
    assert(verdictSvgs >= 2, `Expected >=2 SVG icons in verdict scroll, got ${verdictSvgs}`);
    await page.screenshot({ path: path.join(OUT_DIR, "08-verdict-scroll-v2.png") });

    await page.click("[data-retry]");
    await page.evaluate(() => window.advanceTime?.(100));
    await page.evaluate(() => window.__cloudSwordDebug.killPlayer());
    await page.evaluate(() => window.advanceTime?.(120));
    const sLose = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sLose.mode === "defeat", `Expected defeat, got ${sLose.mode}`);

    // ====== 6. Cinematic Ink-Wash VFX Showcase & Telemetry Assertions ======
    const vfxShots = [
      { scene: "cleave_lotus", stage: "terrace", file: "10-vfx-cleave-cyan-lotus.png", advance: 240 },
      { scene: "ten_thousand_swords", stage: "sword_tomb", file: "11-vfx-ten-thousand-swords.png", advance: 240 },
      { scene: "karma_meteor", stage: "bamboo", file: "12-vfx-karma-lotus-meteor.png", advance: 40 },
      { scene: "thunder_starry", stage: "terrace", file: "13-vfx-thunder-starry-array.png", advance: 80 },
    ];
    const vfxStats = {};
    const vfxV4Stats = {};
    for (const vs of vfxShots) {
      await page.evaluate(
        ({ stage, scene }) => {
          window.__cloudSwordDebug.unlockStage(stage);
          window.__cloudSwordDebug.start();
          window.__cloudSwordDebug.setPlayerHp(999);
          window.__cloudSwordDebug.triggerVfxShowcase(scene);
        },
        vs
      );
      await page.evaluate((ms) => window.advanceTime?.(ms), vs.advance);
      let okShot = false;
      let stSnap = null;
      for (let attempt = 0; attempt < 20; attempt++) {
        stSnap = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
        if (stSnap.mode === "levelup" || stSnap.mode === "encounter") {
          await page.keyboard.press("Digit1");
          await page.evaluate(() => window.advanceTime?.(20));
          continue;
        }
        await page.screenshot({ path: path.join(OUT_DIR, vs.file) });
        const after = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
        if (after.mode === "playing") {
          stSnap = after;
          okShot = true;
          break;
        }
        await page.keyboard.press("Digit1");
        await page.evaluate(() => window.advanceTime?.(20));
      }
      assert(okShot, `Failed to capture unobstructed VFX shot ${vs.file}`);
      vfxStats[vs.scene] = stSnap.vfx;
      vfxV4Stats[vs.scene] = stSnap.v4;
    }
    assert(vfxStats.cleave_lotus?.skySwords > 0, `Expected skySwords > 0 in cleave_lotus: ${JSON.stringify(vfxStats.cleave_lotus)}`);
    assert(vfxStats.cleave_lotus?.bloomLotuses > 0, `Expected bloomLotuses > 0 in cleave_lotus: ${JSON.stringify(vfxStats.cleave_lotus)}`);
    assert(vfxStats.cleave_lotus?.cinemaDim > 0, `Expected cinemaDim > 0 in cleave_lotus: ${JSON.stringify(vfxStats.cleave_lotus)}`);
    assert(vfxStats.ten_thousand_swords?.skySwords >= 10, `Expected >=10 skySwords in ten_thousand_swords: ${JSON.stringify(vfxStats.ten_thousand_swords)}`);
    assert(vfxStats.karma_meteor?.meteors > 0, `Expected meteors > 0 in karma_meteor: ${JSON.stringify(vfxStats.karma_meteor)}`);
    assert(vfxStats.karma_meteor?.monsterTags > 0, `Expected talisman monsterTags > 0 in karma_meteor: ${JSON.stringify(vfxStats.karma_meteor)}`);
    assert(vfxStats.thunder_starry?.arrayLinks > 0, `Expected arrayLinks > 0 in thunder_starry: ${JSON.stringify(vfxStats.thunder_starry)}`);
    assert(vfxStats.thunder_starry?.monsterTags > 0, `Expected thunderMark monsterTags > 0 in thunder_starry: ${JSON.stringify(vfxStats.thunder_starry)}`);
    assert((vfxV4Stats.cleave_lotus?.dynamicLights ?? 0) >= 4, `Expected >=4 dynamicLights in cleave_lotus: ${JSON.stringify(vfxV4Stats.cleave_lotus)}`);
    assert((vfxV4Stats.karma_meteor?.dynamicLights ?? 0) >= 4, `Expected >=4 dynamicLights in karma_meteor: ${JSON.stringify(vfxV4Stats.karma_meteor)}`);
    assert((vfxV4Stats.thunder_starry?.dynamicLights ?? 0) >= 4, `Expected >=4 dynamicLights in thunder_starry: ${JSON.stringify(vfxV4Stats.thunder_starry)}`);
    assert(vfxV4Stats.thunder_starry?.playerActionPose === "meditate", `Expected meditate pose in thunder_starry, got ${JSON.stringify(vfxV4Stats.thunder_starry)}`);

    // ====== 7. Four Worlds × 12 Distinct Maps Verification & Showcase Captures ======
    const allMaps = [
      { id: "terrace", world: "mortal", boss: "primordial_dragon" },
      { id: "bamboo", world: "mortal", boss: "bamboo_spirit", shot: "15-world-mortal-bamboo-grove.png", pos: [14, -10] },
      { id: "sword_tomb", world: "mortal", boss: "sword_colossus", shot: "16-world-mortal-sword-rift.png", pos: [18, -16] },
      { id: "lava_hell", world: "demon", boss: "flame_dragon", shot: "17-world-demon-lava-hell.png", pos: [12, -14] },
      { id: "blood_sea", world: "demon", boss: "blood_asura", shot: "18-world-demon-blood-sea.png", pos: [0, -34] },
      { id: "demon_abyss", world: "demon", boss: "abyss_lord" },
      { id: "frost_abyss", world: "immortal", boss: "frost_serpent" },
      { id: "jade_lotus", world: "immortal", boss: "lotus_immortal", shot: "19-world-immortal-jade-lotus.png", pos: [26, -18] },
      { id: "rosy_palace", world: "immortal", boss: "celestial_general" },
      { id: "star_altar", world: "divine", boss: "astral_dragon", shot: "20-world-divine-star-altar.png", pos: [0, -28] },
      { id: "thunder_court", world: "divine", boss: "thunder_deity" },
      { id: "primordial_chaos", world: "divine", boss: "chaos_progenitor", shot: "21-world-divine-primordial-chaos.png", pos: [24, -22] },
    ];
    const verifiedMaps = [];
    for (const m of allMaps) {
      await page.evaluate(({ id, pos }) => {
        window.__cloudSwordDebug.unlockStage(id);
        window.__cloudSwordDebug.selectStage(id);
        window.__cloudSwordDebug.start();
        window.__cloudSwordDebug.setPlayerHp(99999);
        if (pos) window.__cloudSwordDebug.setPlayerPos(pos[0], pos[1]);
        window.__cloudSwordDebug.spawnHorde(36);
      }, m);
      await page.evaluate(() => window.advanceTime?.(1800));
      let st = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      assert(st.world === m.world, `Map ${m.id}: expected world ${m.world}, got ${st.world}`);
      assert(st.zones.length >= 5, `Map ${m.id}: expected >=5 zones, got ${st.zones.length}`);
      assert(await page.evaluate(() => window.__cloudSwordDebug.teleportToFirstZone()), `Map ${m.id}: teleportToFirstZone failed`);
      if (m.shot) {
        if (m.pos) await page.evaluate((p) => window.__cloudSwordDebug.setPlayerPos(p[0], p[1]), m.pos);
        let okM = false;
        for (let att = 0; att < 15; att++) {
          await page.evaluate(() => window.advanceTime?.(80));
          st = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
          if (st.mode === "levelup" || st.mode === "encounter") {
            await page.keyboard.press("Digit1");
            await page.evaluate(() => window.advanceTime?.(20));
            continue;
          }
          await page.screenshot({ path: path.join(OUT_DIR, m.shot) });
          const aft = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
          if (aft.mode === "playing") { okM = true; break; }
          await page.keyboard.press("Digit1");
          await page.evaluate(() => window.advanceTime?.(20));
        }
        assert(okM, `Failed to capture ${m.shot}`);
      }
      await page.evaluate(() => window.__cloudSwordDebug.jumpStage("dragon"));
      await page.evaluate(() => window.advanceTime?.(120));
      st = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
      assert(st.tribulation.bossKind === m.boss, `Map ${m.id}: expected boss ${m.boss}, got ${st.tribulation.bossKind}`);
      assert((st.v7?.chapterStructuresCount ?? 0) >= 4, `Map ${m.id}: expected chapterStructuresCount >= 4, got ${st.v7?.chapterStructuresCount}`);
      verifiedMaps.push({
        id: m.id,
        world: st.world,
        groundStyle: st.groundStyle,
        rimStyle: st.rimStyle,
        boss: st.tribulation.bossKind,
        layoutArchetype: st.v7?.layoutArchetype,
        chapterStructuresCount: st.v7?.chapterStructuresCount,
      });
    }
    const distinctArchetypes = [...new Set(verifiedMaps.map((m) => m.layoutArchetype))];
    assert(distinctArchetypes.length >= 6, `Expected >= 6 distinct chapter layoutArchetypes, got ${JSON.stringify(distinctArchetypes)}`);

    // ====== 7b. v5.0 Character Form Evolution & Level-Up Ascension VFX ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.selectStage("terrace");
      window.__cloudSwordDebug.selectMainArt("taibai_sword");
      window.__cloudSwordDebug.setRpgProfile({ level: 1, realmIndex: 0 });
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
    });
    await page.evaluate(() => window.advanceTime?.(160));
    const sForm0 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sForm0.player.formTier === 0, `Expected formTier 0 at Lv.1, got ${sForm0.player.formTier}`);
    assert(sForm0.player.formName === "素衣剑客", `Expected 素衣剑客, got ${sForm0.player.formName}`);

    await page.evaluate(() => window.__cloudSwordDebug.setPlayerLevel(15, true));
    await page.evaluate(() => window.advanceTime?.(120));
    const sForm1 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sForm1.player.formTier === 1, `Expected formTier 1 at level 15, got ${sForm1.player.formTier}`);
    assert(sForm1.player.formName === "青玉流风", `Expected 青玉流风, got ${sForm1.player.formName}`);
    assert(sForm1.player.levelUpBurst > 0.5, `Expected levelUpBurst > 0.5 on tier 1 burst, got ${sForm1.player.levelUpBurst}`);

    await page.evaluate(() => {
      window.__cloudSwordDebug.spawnHorde(18);
      window.__cloudSwordDebug.setPlayerLevel(30, false);
    });
    await page.evaluate(() => window.advanceTime?.(260));
    const sForm2 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sForm2.player.formTier === 2, `Expected formTier 2 at level 30, got ${sForm2.player.formTier}`);
    assert(sForm2.player.formName === "金丹法环", `Expected 金丹法环, got ${sForm2.player.formName}`);
    await page.screenshot({ path: path.join(OUT_DIR, "26-player-form-tier2-core.png") });

    await page.evaluate(() => window.__cloudSwordDebug.setPlayerLevel(50, false));
    await page.evaluate(() => window.advanceTime?.(160));
    const sForm3 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sForm3.player.formTier === 3, `Expected formTier 3 at level 50, got ${sForm3.player.formTier}`);
    assert(sForm3.player.formName === "元婴羽化", `Expected 元婴羽化, got ${sForm3.player.formName}`);

    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("star_altar");
      window.__cloudSwordDebug.selectStage("star_altar");
      window.__cloudSwordDebug.selectMainArt("purple_seal");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.setPlayerPos(0, -14);
      window.__cloudSwordDebug.spawnHorde(24);
      window.__cloudSwordDebug.setPlayerLevel(75, true);
    });
    await page.evaluate(() => window.advanceTime?.(180));
    const sForm4 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sForm4.player.formTier === 4, `Expected formTier 4 at level 75, got ${sForm4.player.formTier}`);
    assert(sForm4.player.formName === "化神谪仙", `Expected 化神谪仙, got ${sForm4.player.formName}`);
    assert(sForm4.player.levelUpBurst > 0.4, `Expected levelUpBurst > 0.4 on tier 4 burst, got ${sForm4.player.levelUpBurst}`);
    await page.screenshot({ path: path.join(OUT_DIR, "27-player-form-tier4-ascended-burst.png") });

    // Return to Cloud-Deep Town & open Cave Abode: verify Cultivation system, Records MVP skill icons, then capture 4-world selector
    await page.goto(URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    await page.evaluate(() => window.__cloudSwordDebug.start());
    await page.waitForTimeout(100);
    const baseMaxHp = JSON.parse(await page.evaluate(() => window.render_game_to_text())).player.maxHp;
    await page.goto(URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.click('[data-town-tab="cultivation"]');
    await page.waitForTimeout(150);
    const meridianCardCount = await page.locator(".meridian-card").count();
    const meridianSvgCount = await page.locator(".meridian-card svg.skill-seal-svg").count();
    assert(meridianCardCount === 8, `Expected 8 meridian cards, got ${meridianCardCount}`);
    assert(meridianSvgCount === 8, `Expected 8 meridian SVGs, got ${meridianSvgCount}`);

    await page.evaluate(() => {
      window.__cloudSwordDebug.addSouls(600);
    });
    await page.waitForTimeout(100);
    await page.click('[data-upgrade-meridian="meridian_heart"]');
    await page.click('[data-upgrade-meridian="meridian_edge"]');
    await page.click('[data-upgrade-meridian="meridian_reroll"]');
    await page.click('[data-upgrade-meridian="meridian_nirvana"]');
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(OUT_DIR, "25-cultivation-meridians.png") });

    const sCultMenu = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sCultMenu.cultivationRank === 4, `Expected cultivationRank 4 after 4 upgrades, got ${sCultMenu.cultivationRank}`);

    await page.click("[data-start]");
    await page.waitForTimeout(120);
    const sCultRun = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sCultRun.player.maxHp > baseMaxHp, `Expected maxHp > ${baseMaxHp} after meridian_heart upgrade, got ${sCultRun.player.maxHp}`);
    assert(sCultRun.rerollsLeft === 1, `Expected rerollsLeft 1, got ${sCultRun.rerollsLeft}`);
    assert(sCultRun.revivesLeft === 1, `Expected revivesLeft 1, got ${sCultRun.revivesLeft}`);

    // Verify level-up reroll button ("逆天改命")
    await page.evaluate(() => window.__cloudSwordDebug.maxFusionPair("cyan_lotus_song"));
    await page.waitForTimeout(120);
    const rerollBtnCount = await page.locator("[data-reroll]").count();
    assert(rerollBtnCount === 1, `Expected [data-reroll] button on levelup, got ${rerollBtnCount}`);
    await page.click("[data-reroll]");
    await page.waitForTimeout(100);
    const sAfterReroll = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sAfterReroll.rerollsLeft === 0, `Expected rerollsLeft 0 after reroll, got ${sAfterReroll.rerollsLeft}`);
    await page.keyboard.press("Digit1");
    await page.evaluate(() => window.advanceTime?.(40));

    // Verify Nirvana revive ("涅槃护心")
    await page.evaluate(() => window.__cloudSwordDebug.triggerPlayerHit(99999));
    await page.waitForTimeout(120);
    const sAfterRevive = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sAfterRevive.mode === "playing", `Expected mode playing after Nirvana revive, got ${sAfterRevive.mode}`);
    assert(sAfterRevive.revivesLeft === 0, `Expected revivesLeft 0 after Nirvana revive, got ${sAfterRevive.revivesLeft}`);
    assert(sAfterRevive.player.hp >= 50, `Expected hp >= 50 after Nirvana revive, got ${sAfterRevive.player.hp}`);

    // Return to Cloud-Deep Town & open Cave Abode: verify lossless reset ("散功重修")
    await page.goto(URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    await page.click('[data-town-tab="cultivation"]');
    await page.waitForTimeout(120);
    await page.click("[data-reset-cultivation]");
    await page.waitForTimeout(120);
    const sAfterReset = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sAfterReset.cultivationRank === 0, `Expected cultivationRank 0 after reset, got ${sAfterReset.cultivationRank}`);

    await page.click('[data-cult-sub="records"]');
    await page.waitForTimeout(100);
    const recordMvpSvgs = await page.locator(".record-mvp-chip svg.skill-seal-svg").count();
    assert(recordMvpSvgs >= 1, `Expected >=1 SVG icon in Cave Abode records MVP chips, got ${recordMvpSvgs}`);
    await page.click('[data-tab="campaign"]');
    await page.click('[data-world-tab="divine"]');
    await page.evaluate(() => window.advanceTime?.(1600));
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(OUT_DIR, "22-menu-four-worlds-selector.png") });

    assert(errors.length === 0, `Browser errors detected:\n${errors.join("\n")}`);
    const report = {
      ok: true,
      version: "7.0-massive-world-buildings-caves-cliffs-ocean",
      unlockedStagesCountInitial: s0.unlockedStagesCount,
      verifiedMaps,
      v7GrandWorld: {
        townRadius: s0.arenaRadius,
        townObstacles: s0.v6?.obstaclesCount,
        townPlatforms: s0.v6?.platformsCount,
        townBuildings: s0.v7?.buildingsCount,
        townCavesTotal: s0.v7?.cavesTotal,
        townCavesExplored: sTownCave.v7?.cavesExplored,
        townWaterfalls: s0.v7?.waterfallsCount,
        townPierY: sTownPier.v6?.playerY,
        townPierDist: Number(townPierDist.toFixed(1)),
        swordFlightToggle: [sFlightOn.v7?.swordFlight, sFlightOff.v7?.swordFlight],
        oceanEnabled: s0.v7?.oceanEnabled,
        expeditionRadius: sPlat.arenaRadius,
        expeditionObstacles: sPlat.v6?.obstaclesCount,
        expeditionPlatforms: sPlat.v6?.platformsCount,
        expeditionBuildings: sPlat.v7?.buildingsCount,
        expeditionCavesTotal: sPlat.v7?.cavesTotal,
        expeditionCavesExplored: sExpCave.v7?.cavesExplored,
        expeditionWaterfalls: sPlat.v7?.waterfallsCount,
        expeditionRegions: sPlat.v7?.regionsCount,
        expeditionChests: sPlat.v6?.chestsTotal,
        expeditionBreakables: sPlat.v6?.breakablesTotal,
        expeditionLayoutArchetype: sPlat.v7?.layoutArchetype,
        expeditionChapterStructures: sPlat.v7?.chapterStructuresCount,
        distinctArchetypes,
        teleportPierDist: Number(tpPierDist.toFixed(1)),
      },
      v6World: {
        initialMode: s0.mode,
        inTown: s0.v6?.inTown,
        fogOfWarRemoved: s0.v6?.explorationPct === undefined,
        pitchModesTested: [sPitch1.v6?.cameraPitchMode, sPitch2.v6?.cameraPitchMode],
        zoomTested: sZoom.v6?.cameraZoom,
        townDaisY: sTownDais.v6?.playerY,
        forgeCollisionDist: Number(forgeDist.toFixed(2)),
        sanctumPlatformY: sPlat.v6?.playerY,
        breakablesSmashed: sExplore.broken,
        chestOpened: sExplore.chestOk,
        questClaimedTo: sQuestAfter.v6?.activeQuestId,
        questCompletedCount: sQuestAfter.v6?.questCompletedCount,
        secretThemesVerified: [sSecretStart.v6?.activeSecretTheme, sJade.v6?.activeSecretTheme],
      },
      v5Rpg: {
        startLevel: s0.v5?.playerLevel,
        startRealm: s0.v5?.rpgRealmName,
        difficultySwitch: sDiffHard.v5?.difficulty,
        saveExportPrefix: exportedCode.slice(0, 5),
        secretRealmLevelReached: sSecretLv.v5?.playerLevel,
        groundLootCount: sLoot.v5?.groundLootCount,
        treasureSkySwords: sTreasure.vfx?.skySwords,
        treasureCooldownE: sTreasure.v5?.treasureCooldowns?.[0],
        ch1ClearedChapters: sCh1Win.v5?.clearedChaptersCount,
        equippedTreasureQ: sTrEq.v5?.equippedTreasures?.[1],
        postTribulationRealm: sTribWin.v5?.rpgRealmName,
      },
      hitStreaksOnCleave: sHit.hitStreaksActive,
      archerFired: sawProjectile,
      wolfTelegraphed: sawTelegraph,
      encounterBuffBonus: sPostEnc.runDamageBonus,
      bossClockLocked: sFrost.elapsed === elapsed0,
      bossesVerified: ["primordial_dragon", "bamboo_spirit", "sword_colossus", "frost_serpent"],
      newBestiaryVerified: sBestiary.archetypes,
      vfxStats,
      v4Overhaul: {
        cleavePose: sHit.v4?.playerActionPose,
        cleaveDynamicLights: sHit.v4?.dynamicLights,
        cleavePopups: sHit.v4?.combatPopups,
        maxBisectedKills: maxBisected,
        vfxV4Stats,
      },
      v31Telemetry: {
        totalDamageDealt: sPrePause.totalDamageDealt,
        skillStatsCount: sPrePause.skillStatsCount,
        recordMvpSvgs,
      },
      v32Cultivation: {
        meridianCardCount,
        meridianSvgCount,
        boughtRank: sCultMenu.cultivationRank,
        baseMaxHp,
        startMaxHp: sCultRun.player.maxHp,
        revivedHp: Math.round(sAfterRevive.player.hp),
        resetRank: sAfterReset.cultivationRank,
      },
      v33Evolution: {
        tier0: { tier: sForm0.player.formTier, name: sForm0.player.formName },
        tier1: { tier: sForm1.player.formTier, name: sForm1.player.formName, burst: sForm1.player.levelUpBurst },
        tier2: { tier: sForm2.player.formTier, name: sForm2.player.formName },
        tier3: { tier: sForm3.player.formTier, name: sForm3.player.formName },
        tier4: { tier: sForm4.player.formTier, name: sForm4.player.formName, burst: sForm4.player.levelUpBurst },
      },
      expandedMap: {
        arenaRadius: sMap0.arenaRadius,
        initialZones: sMap0.zones.length,
        midPos: [sMapMid.player.x, sMapMid.player.z],
        clampedPos: [sMapClamp.player.x, sMapClamp.player.z],
        compassTag: compassTagText,
      },
      dragonActiveMonsters: sDragon.activeMonsters,
      dragonDrawCalls: sDragon.drawCalls,
      victorySouls: sWin.swordSouls,
      errors: errors.length,
    };
    fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGKILL");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
