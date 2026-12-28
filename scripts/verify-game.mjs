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

async function launchBrowser() {
  const executablePath = findLocalChromium();
  const candidates = [
    ["--use-gl=angle", "--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"],
    ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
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
  const server = spawn(
    "npx",
    ["vite", "preview", "--port", String(PORT), "--host", "127.0.0.1", "--strictPort"],
    { cwd: ROOT, stdio: "pipe" }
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

    // ====== 1. Cave Abode v2.0: Calamity stepper + Stages + Relics + Codex Mastery ======
    const s0 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(s0.mode === "menu", `Expected menu mode, got ${s0.mode}`);
    await page.click('[data-calamity-step="1"]');
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(OUT_DIR, "01-cave-abode-v2.png") });

    const savedCal = JSON.parse(await page.evaluate(() => localStorage.getItem("cloud_sword_chime_save_v1")));
    assert(savedCal.calamityLevel === 1, `Expected calamityLevel=1 saved, got ${savedCal.calamityLevel}`);

    await page.click('[data-unlock-stage="bamboo"]');
    await page.evaluate(() => window.__cloudSwordDebug.addSouls(240));
    await page.click('[data-tab="roots"]');
    await page.waitForTimeout(100);
    await page.click('[data-select-weapon="qiankun_disc"]');
    await page.click('[data-relic="jade_cleave"]');
    await page.click('[data-upgrade-root="mountain_still"]');
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(OUT_DIR, "02-weapons-relics-v2.png") });

    const saved2 = JSON.parse(await page.evaluate(() => localStorage.getItem("cloud_sword_chime_save_v1")));
    assert(saved2.selectedRelic === "jade_cleave", `Expected jade_cleave equipped, got ${saved2.selectedRelic}`);
    assert(saved2.unlockedRelics.includes("jade_cleave"), "jade_cleave missing from unlockedRelics");

    await page.click('[data-tab="codex"]');
    await page.waitForTimeout(80);
    const codexText = await page.textContent(".cave-panel");
    assert(codexText && codexText.includes("剑谱悟道"), "Missing codex mastery banner");
    assert(
      codexText.includes("百妖图录") &&
        codexText.includes("灵狐妖羽") &&
        codexText.includes("赤焰丹童") &&
        codexText.includes("断剑尸傀") &&
        codexText.includes("翠竹刀螂") &&
        codexText.includes("玄冰妖蟾") &&
        codexText.includes("镇殿铜人"),
      "Codex missing new bestiary monsters"
    );
    // Reset calamity back to 0 for baseline pacing assertions
    await page.click('[data-calamity-step="-1"]');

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
    await page.screenshot({ path: path.join(OUT_DIR, "03-hit-feel-cleave.png") });
    await page.evaluate(() => {
      window.__cloudSwordDebug.setKey("KeyD", false);
      window.__cloudSwordDebug.setKey("Space", false);
    });

    // Verify all 4 main weapons kill enemies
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
    }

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
      window.__cloudSwordDebug.setPlayerHp(999);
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
    await page.click('[data-choice-index="0"]');
    await page.evaluate(() => {
      window.__cloudSwordDebug.jumpStage("dragon");
      window.__cloudSwordDebug.spawnHorde(1350);
    });
    await page.evaluate(() => window.advanceTime?.(1800));
    let sDragon = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    if (sDragon.mode === "levelup") {
      await page.keyboard.press("Digit1");
      await page.evaluate(() => window.advanceTime?.(200));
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
    for (let t = 0; t < 16; t++) {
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

    // ====== 5b. Expanded 10.6x Realm Map, Bounds Clamp & Ink-Wash Compass Verification ======
    await page.evaluate(() => {
      window.__cloudSwordDebug.unlockStage("terrace");
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.setPlayerHp(999);
      window.__cloudSwordDebug.spawnEncounter();
    });
    await page.evaluate(() => window.advanceTime?.(60));
    const sMap0 = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sMap0.arenaRadius === 140, `Expected arenaRadius === 140, got ${sMap0.arenaRadius}`);
    assert(sMap0.zones.length >= 5, `Expected >= 5 zones on expanded terrace, got ${sMap0.zones.length}`);

    // Verify player moves cleanly outside legacy 43u arena into the Eight Roads / Outer Ring
    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(96, -72));
    await page.evaluate(() => window.advanceTime?.(100));
    const sMapMid = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(
      Math.hypot(sMapMid.player.x, sMapMid.player.z) > 43,
      `Expected player beyond old 43u radius, got (${sMapMid.player.x}, ${sMapMid.player.z})`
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
    assert(compassTagText?.includes("八方古道"), `Expected 八方古道 in compass tag, got ${compassTagText}`);
    assert(compassTagText?.includes("奇遇"), `Expected 奇遇 marker active in compass tag, got ${compassTagText}`);

    // Verify radial boundary clamp at 138.2u
    await page.evaluate(() => window.__cloudSwordDebug.setPlayerPos(180, 0));
    await page.evaluate(() => window.advanceTime?.(40));
    const sMapClamp = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(
      sMapClamp.player.x <= 138.3 && sMapClamp.player.x >= 137.0,
      `Expected player clamped near 138.2, got (${sMapClamp.player.x}, ${sMapClamp.player.z})`
    );

    // Jump back into dragon finale so Victory/Defeat check proceeds identically
    await page.evaluate(() => {
      window.__cloudSwordDebug.start();
      window.__cloudSwordDebug.jumpStage("dragon");
    });
    await page.evaluate(() => window.advanceTime?.(120));

    // Victory & Defeat + Calamity unlock check
    await page.evaluate(() => window.__cloudSwordDebug.damageBossToZero());
    await page.evaluate(() => window.advanceTime?.(200));
    const sWin = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    assert(sWin.mode === "victory", `Expected victory, got ${sWin.mode}`);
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
    }
    assert(vfxStats.cleave_lotus?.skySwords > 0, `Expected skySwords > 0 in cleave_lotus: ${JSON.stringify(vfxStats.cleave_lotus)}`);
    assert(vfxStats.cleave_lotus?.bloomLotuses > 0, `Expected bloomLotuses > 0 in cleave_lotus: ${JSON.stringify(vfxStats.cleave_lotus)}`);
    assert(vfxStats.cleave_lotus?.cinemaDim > 0, `Expected cinemaDim > 0 in cleave_lotus: ${JSON.stringify(vfxStats.cleave_lotus)}`);
    assert(vfxStats.ten_thousand_swords?.skySwords >= 10, `Expected >=10 skySwords in ten_thousand_swords: ${JSON.stringify(vfxStats.ten_thousand_swords)}`);
    assert(vfxStats.karma_meteor?.meteors > 0, `Expected meteors > 0 in karma_meteor: ${JSON.stringify(vfxStats.karma_meteor)}`);
    assert(vfxStats.karma_meteor?.monsterTags > 0, `Expected talisman monsterTags > 0 in karma_meteor: ${JSON.stringify(vfxStats.karma_meteor)}`);
    assert(vfxStats.thunder_starry?.arrayLinks > 0, `Expected arrayLinks > 0 in thunder_starry: ${JSON.stringify(vfxStats.thunder_starry)}`);
    assert(vfxStats.thunder_starry?.monsterTags > 0, `Expected thunderMark monsterTags > 0 in thunder_starry: ${JSON.stringify(vfxStats.thunder_starry)}`);

    assert(errors.length === 0, `Browser errors detected:\n${errors.join("\n")}`);
    const report = {
      ok: true,
      version: "2.0",
      hitStreaksOnCleave: sHit.hitStreaksActive,
      archerFired: sawProjectile,
      wolfTelegraphed: sawTelegraph,
      encounterBuffBonus: sPostEnc.runDamageBonus,
      bossClockLocked: sFrost.elapsed === elapsed0,
      bossesVerified: ["primordial_dragon", "bamboo_spirit", "sword_colossus", "frost_serpent"],
      newBestiaryVerified: sBestiary.archetypes,
      vfxStats,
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
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
