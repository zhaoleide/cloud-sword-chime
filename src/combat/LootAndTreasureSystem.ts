import type { PentatonicSynth } from "../audio/PentatonicSynth";
import { ARTS_DATA, PASSIVE_ART_IDS, SUB_ART_IDS } from "../data/artsData";
import {
  DIFFICULTIES_DATA,
  EQUIP_RARITY_META,
  generateEquipmentDrop,
  getSecretTierDef,
  rarityRank,
  SECRET_REALMS_DATA,
  shouldAutoSalvage,
  TREASURE_IDS,
  TREASURES_DATA,
} from "../data/rpgData";
import type { SceneManager } from "../render/SceneManager";
import type {
  ArtId,
  DifficultyId,
  EquipRarity,
  EquipmentItem,
  GroundLootSlot,
  RunKind,
  RunLootSummary,
  SaveData,
  SecretRealmId,
  TreasureId,
} from "../types";
import type { CombatCallbacks, DivineArtsSystem } from "./DivineArtsSystem";
import type { HordeManager, KillCallbackPayload } from "./HordeManager";
import type { PlayerController } from "./PlayerController";
import type { RealmDirector } from "./RealmDirector";

export const MAX_GROUND_LOOT = 48;

export interface LootCallbacks {
  onEquipCollected: (item: EquipmentItem, autoSalvaged: boolean, stones: number, iron: number) => void;
  onTomeCollected: (artId: ArtId, alreadyLearned: boolean, stones: number) => void;
  onTreasureCollected: (treasureId: TreasureId, isDup: boolean, essence: number) => void;
  onCurrencyCollected: (kind: "stones" | "pills" | "iron", amount: number) => void;
  onNotice: (text: string, duration: number) => void;
}

export class LootAndTreasureSystem {
  readonly groundLoot: GroundLootSlot[] = [];
  readonly treasureCooldowns: [number, number] = [0, 0];
  readonly treasureMaxCooldowns: [number, number] = [16, 16];

  asuraBannerTimer = 0;
  bellInvulnTimer = 0;
  frostMirrorTimer = 0;
  pagodaBuffTimer = 0;
  xpShrineMult = 1.0;

  runLoot: RunLootSummary = this.createEmptySummary();

  private cursor = 0;
  private readonly queryBuf: number[] = [];

  constructor() {
    for (let i = 0; i < MAX_GROUND_LOOT; i++) {
      this.groundLoot.push({
        active: false,
        x: 0,
        y: 0.25,
        z: 0,
        vx: 0,
        vz: 0,
        age: 0,
        magnetized: false,
        kind: "stones",
        rarity: "common",
        label: "",
        colorHex: "#D99B26",
      });
    }
  }

  private createEmptySummary(): RunLootSummary {
    return {
      equips: 0,
      tomes: 0,
      treasures: 0,
      stones: 0,
      iron: 0,
      pills: 0,
      highlights: [],
    };
  }

  get activeLootCount(): number {
    let n = 0;
    for (let i = 0; i < MAX_GROUND_LOOT; i++) {
      if (this.groundLoot[i].active) n += 1;
    }
    return n;
  }

  get isInvulnerableFromTreasure(): boolean {
    return this.bellInvulnTimer > 0 || this.frostMirrorTimer > 0;
  }

  get treasureAuraDmgMult(): number {
    let mult = 1.0;
    if (this.asuraBannerTimer > 0) mult *= 1.38;
    if (this.pagodaBuffTimer > 0) mult *= 1.45;
    return mult;
  }

  reset(): void {
    for (let i = 0; i < MAX_GROUND_LOOT; i++) {
      const s = this.groundLoot[i];
      s.active = false;
      s.equipItem = undefined;
      s.artId = undefined;
      s.treasureId = undefined;
    }
    this.treasureCooldowns[0] = 0;
    this.treasureCooldowns[1] = 0;
    this.asuraBannerTimer = 0;
    this.bellInvulnTimer = 0;
    this.frostMirrorTimer = 0;
    this.pagodaBuffTimer = 0;
    this.xpShrineMult = 1.0;
    this.runLoot = this.createEmptySummary();
  }

  addHighlight(label: string, color: string): void {
    if (this.runLoot.highlights.length < 16) {
      this.runLoot.highlights.push({ label, color });
    }
  }

  spawnGroundLoot(params: {
    x: number;
    z: number;
    kind: GroundLootSlot["kind"];
    rarity: EquipRarity;
    label: string;
    colorHex: string;
    equipItem?: EquipmentItem;
    artId?: ArtId;
    treasureId?: TreasureId;
    amount?: number;
  }): void {
    let slot = this.groundLoot[this.cursor];
    // Prefer an empty slot before overwriting an existing high-rarity item
    for (let k = 0; k < MAX_GROUND_LOOT; k++) {
      const idx = (this.cursor + k) % MAX_GROUND_LOOT;
      if (!this.groundLoot[idx].active) {
        slot = this.groundLoot[idx];
        this.cursor = (idx + 1) % MAX_GROUND_LOOT;
        break;
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const spd = 2.4 + Math.random() * 2.8;
    slot.active = true;
    slot.x = params.x;
    slot.y = 0.25;
    slot.z = params.z;
    slot.vx = Math.cos(ang) * spd;
    slot.vz = Math.sin(ang) * spd;
    slot.age = 0;
    slot.magnetized = false;
    slot.kind = params.kind;
    slot.rarity = params.rarity;
    slot.label = params.label;
    slot.colorHex = params.colorHex;
    slot.equipItem = params.equipItem;
    slot.artId = params.artId;
    slot.treasureId = params.treasureId;
    slot.amount = params.amount;
  }

  private pickRandomTomeArt(save: SaveData): ArtId {
    const pool = [...SUB_ART_IDS, ...PASSIVE_ART_IDS];
    const unlearned = pool.filter((id) => !save.learnedArts[id]);
    if (unlearned.length > 0 && Math.random() < 0.78) {
      return unlearned[Math.floor(Math.random() * unlearned.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  onMonsterKilled(
    payload: KillCallbackPayload,
    save: SaveData,
    runKind: RunKind,
    targetLevel: number,
    difficultyId: DifficultyId,
    secretRealmId: SecretRealmId,
    lootLuck: number
  ): void {
    const diff = DIFFICULTIES_DATA[difficultyId];
    const secretDef = runKind === "secret_realm" ? SECRET_REALMS_DATA[secretRealmId] : null;
    const tierDef = runKind === "secret_realm" ? getSecretTierDef(save.secretRealmTier) : null;

    const dropMult = diff.dropRateMult * (1 + lootLuck * 0.45) * (tierDef ? 0.9 + tierDef.rewardMult * 0.15 : 1);
    const rarityBonus =
      diff.rarityBonus +
      lootLuck * 0.35 +
      (secretDef?.rarityBonus ?? 0) +
      (tierDef?.rarityBonus ?? 0);

    const equipChance = (payload.isElite ? 0.58 : 0.048) * dropMult * (secretDef?.equipDropMult ?? 1);
    if (Math.random() < Math.min(1.0, equipChance)) {
      const guaranteedMin: EquipRarity | undefined = payload.isElite ? "spirit" : undefined;
      const item = generateEquipmentDrop(targetLevel + (payload.isElite ? 1 : 0), rarityBonus, {
        guaranteedMin,
      });
      const meta = EQUIP_RARITY_META[item.rarity];
      this.spawnGroundLoot({
        x: payload.x,
        z: payload.z,
        kind: "equip",
        rarity: item.rarity,
        label: `【${meta.name}】${item.name}`,
        colorHex: meta.color,
        equipItem: item,
      });
    }

    const tomeChance = (payload.isElite ? 0.24 : 0.008) * dropMult * (secretDef?.tomeMult ?? 1);
    if (Math.random() < Math.min(0.65, tomeChance)) {
      const artId = this.pickRandomTomeArt(save);
      const art = ARTS_DATA[artId];
      this.spawnGroundLoot({
        x: payload.x + 0.4,
        z: payload.z - 0.3,
        kind: "tome",
        rarity: "epic",
        label: `【秘籍】${art.name}`,
        colorHex: "#9A6BFF",
        artId,
      });
    }

    const ironChance = (payload.isElite ? 0.65 : 0.032) * dropMult * (secretDef?.ironMult ?? 1);
    if (Math.random() < Math.min(0.95, ironChance)) {
      const amt = Math.max(2, Math.round((payload.isElite ? 10 : 3) * (1 + targetLevel * 0.08) * (secretDef?.ironMult ?? 1)));
      this.spawnGroundLoot({
        x: payload.x - 0.3,
        z: payload.z + 0.2,
        kind: "iron",
        rarity: "treasure",
        label: `玄铁 ×${amt}`,
        colorHex: "#4E9AE6",
        amount: amt,
      });
    }

    const pillChance = (payload.isElite ? 0.28 : 0.005) * dropMult * (secretDef?.pillMult ?? 1);
    if (Math.random() < Math.min(0.55, pillChance)) {
      this.spawnGroundLoot({
        x: payload.x + 0.2,
        z: payload.z + 0.4,
        kind: "pills",
        rarity: "immortal",
        label: "破境丹 ×1",
        colorHex: "#F0B840",
        amount: 1,
      });
    }

    const stoneChance = (payload.isElite ? 0.72 : 0.085) * dropMult * (secretDef?.stoneMult ?? 1);
    if (Math.random() < Math.min(0.9, stoneChance)) {
      const amt = Math.max(5, Math.round((payload.isElite ? 22 : 6) * (1 + targetLevel * 0.14) * (secretDef?.stoneMult ?? 1)));
      this.spawnGroundLoot({
        x: payload.x,
        z: payload.z,
        kind: "stones",
        rarity: "spirit",
        label: `灵石 ×${amt}`,
        colorHex: "#36B882",
        amount: amt,
      });
    }
  }

  onBossKilled(
    x: number,
    z: number,
    save: SaveData,
    targetLevel: number,
    difficultyId: DifficultyId,
    secretRealmId: SecretRealmId,
    runKind: RunKind,
    lootLuck: number,
    collectImmediately: boolean,
    cb: LootCallbacks
  ): void {
    const diff = DIFFICULTIES_DATA[difficultyId];
    const secretDef = runKind === "secret_realm" ? SECRET_REALMS_DATA[secretRealmId] : null;
    const rarityBonus = diff.rarityBonus + lootLuck * 0.45 + 0.35 + (secretDef?.rarityBonus ?? 0);

    const eqCount = 3;
    for (let i = 0; i < eqCount; i++) {
      const guaranteedMin: EquipRarity = i === 0 ? (targetLevel >= 55 ? "immortal" : "epic") : "treasure";
      const item = generateEquipmentDrop(targetLevel + 2, rarityBonus, { guaranteedMin });
      const meta = EQUIP_RARITY_META[item.rarity];
      const ang = (i / eqCount) * Math.PI * 2;
      const sx = x + Math.cos(ang) * 2.2;
      const sz = z + Math.sin(ang) * 2.2;
      if (collectImmediately) {
        this.processEquipCollect(item, save, cb);
      } else {
        this.spawnGroundLoot({
          x: sx,
          z: sz,
          kind: "equip",
          rarity: item.rarity,
          label: `【${meta.name}】${item.name}`,
          colorHex: meta.color,
          equipItem: item,
        });
      }
    }

    const artId = this.pickRandomTomeArt(save);
    if (collectImmediately) {
      this.processTomeCollect(artId, save, cb);
    } else {
      this.spawnGroundLoot({
        x: x + 1.8,
        z: z - 1.5,
        kind: "tome",
        rarity: "epic",
        label: `【秘籍】${ARTS_DATA[artId].name}`,
        colorHex: "#A874FF",
        artId,
      });
    }

    const pillAmt = Math.max(1, Math.round((targetLevel >= 40 ? 2 : 1) * (secretDef?.pillMult ?? 1)));
    const ironAmt = Math.max(15, Math.round((18 + targetLevel * 1.4) * (secretDef?.ironMult ?? 1)));
    const stoneAmt = Math.max(60, Math.round((75 + targetLevel * 12) * diff.dropRateMult * (secretDef?.stoneMult ?? 1)));
    if (collectImmediately) {
      this.processCurrencyCollect("pills", pillAmt, cb);
      this.processCurrencyCollect("iron", ironAmt, cb);
      this.processCurrencyCollect("stones", stoneAmt, cb);
    } else {
      this.spawnGroundLoot({ x: x - 1.8, z: z - 1.2, kind: "pills", rarity: "immortal", label: `破境丹 ×${pillAmt}`, colorHex: "#F0B840", amount: pillAmt });
      this.spawnGroundLoot({ x: x - 1.4, z: z + 1.8, kind: "iron", rarity: "treasure", label: `玄铁 ×${ironAmt}`, colorHex: "#4E9AE6", amount: ironAmt });
      this.spawnGroundLoot({ x: x + 1.4, z: z + 1.8, kind: "stones", rarity: "spirit", label: `灵石 ×${stoneAmt}`, colorHex: "#36B882", amount: stoneAmt });
    }

    // Small bonus chance to drop an unlocked/unowned treasure on high-tier boss kill
    if (Math.random() < (difficultyId === "divine_hell" ? 0.35 : 0.14)) {
      const unowned = TREASURE_IDS.filter((tid) => !save.unlockedTreasures[tid]);
      const tid = unowned.length > 0 ? unowned[Math.floor(Math.random() * unowned.length)] : TREASURE_IDS[Math.floor(Math.random() * TREASURE_IDS.length)];
      if (collectImmediately) {
        this.processTreasureCollect(tid, cb);
      } else {
        this.spawnGroundLoot({
          x,
          z: z - 2.6,
          kind: "treasure",
          rarity: "divine",
          label: `【法宝】${TREASURES_DATA[tid].name}`,
          colorHex: "#D93829",
          treasureId: tid,
        });
      }
    }
  }

  private processEquipCollect(item: EquipmentItem, save: SaveData, cb: LootCallbacks): void {
    const auto = shouldAutoSalvage(item.rarity, save.autoSalvageMaxRarity) || save.inventory.length >= 60;
    const meta = EQUIP_RARITY_META[item.rarity];
    this.runLoot.equips += 1;
    if (rarityRank(item.rarity) >= rarityRank("epic")) {
      this.addHighlight(`【${meta.name}】${item.name}`, meta.color);
    }
    cb.onEquipCollected(item, auto, meta.salvageStones, meta.salvageIron);
  }

  private processTomeCollect(artId: ArtId, save: SaveData, cb: LootCallbacks): void {
    const already = Boolean(save.learnedArts[artId]);
    const art = ARTS_DATA[artId];
    this.runLoot.tomes += 1;
    this.addHighlight(`【秘籍】${art.name}`, "#9A6BFF");
    cb.onTomeCollected(artId, already, 45);
  }

  private processTreasureCollect(tid: TreasureId, cb: LootCallbacks): void {
    const def = TREASURES_DATA[tid];
    this.runLoot.treasures += 1;
    this.addHighlight(`【法宝】${def.name}`, def.color);
    cb.onTreasureCollected(tid, false, 3);
  }

  private processCurrencyCollect(kind: "stones" | "pills" | "iron", amount: number, cb: LootCallbacks): void {
    if (kind === "stones") this.runLoot.stones += amount;
    else if (kind === "iron") this.runLoot.iron += amount;
    else {
      this.runLoot.pills += amount;
      this.addHighlight(`破境丹 ×${amount}`, "#E8B030");
    }
    cb.onCurrencyCollected(kind, amount);
  }

  vacuumAll(
    save: SaveData,
    cb: LootCallbacks
  ): number {
    let count = 0;
    for (let i = 0; i < MAX_GROUND_LOOT; i++) {
      const s = this.groundLoot[i];
      if (!s.active) continue;
      count += 1;
      this.collectSlot(s, save, cb);
    }
    return count;
  }

  private collectSlot(s: GroundLootSlot, save: SaveData, cb: LootCallbacks): void {
    if (s.kind === "equip" && s.equipItem) {
      this.processEquipCollect(s.equipItem, save, cb);
    } else if (s.kind === "tome" && s.artId) {
      this.processTomeCollect(s.artId, save, cb);
    } else if (s.kind === "treasure" && s.treasureId) {
      this.processTreasureCollect(s.treasureId, cb);
    } else if ((s.kind === "stones" || s.kind === "pills" || s.kind === "iron") && s.amount) {
      this.processCurrencyCollect(s.kind, s.amount, cb);
    }
    s.active = false;
    s.equipItem = undefined;
    s.artId = undefined;
    s.treasureId = undefined;
  }

  update(
    dt: number,
    player: PlayerController,
    save: SaveData,
    cdCut: number,
    magnetRadius: number,
    cb: LootCallbacks
  ): void {
    if (this.asuraBannerTimer > 0) this.asuraBannerTimer = Math.max(0, this.asuraBannerTimer - dt);
    if (this.bellInvulnTimer > 0) this.bellInvulnTimer = Math.max(0, this.bellInvulnTimer - dt);
    if (this.frostMirrorTimer > 0) this.frostMirrorTimer = Math.max(0, this.frostMirrorTimer - dt);
    if (this.pagodaBuffTimer > 0) this.pagodaBuffTimer = Math.max(0, this.pagodaBuffTimer - dt);

    for (let idx = 0; idx < 2; idx++) {
      const tid = save.equippedTreasures[idx];
      this.treasureMaxCooldowns[idx] = tid
        ? Math.max(5.5, TREASURES_DATA[tid].cd * (1 - cdCut))
        : 16;
      if (this.treasureCooldowns[idx] > 0) {
        this.treasureCooldowns[idx] = Math.max(0, this.treasureCooldowns[idx] - dt);
      }
    }

    const pickR = Math.max(1.5, Math.min(2.6, 1.8));
    const magR = Math.max(6.2, magnetRadius * 1.15);
    const magRSq = magR * magR;

    for (let i = 0; i < MAX_GROUND_LOOT; i++) {
      const s = this.groundLoot[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age > 45) {
        // Never lose ground loot on timeout — auto-collect high value items!
        this.collectSlot(s, save, cb);
        continue;
      }

      if (s.age < 0.45) {
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        s.vx *= Math.pow(0.06, dt);
        s.vz *= Math.pow(0.06, dt);
        const hopT = s.age / 0.45;
        s.y = 0.25 + Math.sin(hopT * Math.PI) * 1.65;
      } else {
        s.y = 0.25 + Math.sin(s.age * 3.8 + i) * 0.1;
      }

      const dx = player.x - s.x;
      const dz = player.z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= magRSq && s.age >= 0.38) {
        s.magnetized = true;
      }
      if (s.magnetized) {
        const d = Math.sqrt(dSq) || 0.001;
        const pull = 18.0 + s.age * 2.0;
        s.x += (dx / d) * pull * dt;
        s.z += (dz / d) * pull * dt;
      }
      if (dSq <= pickR * pickR && s.age >= 0.35) {
        this.collectSlot(s, save, cb);
      }
    }
  }

  castTreasure(
    slotIndex: 0 | 1,
    save: SaveData,
    player: PlayerController,
    horde: HordeManager,
    arts: DivineArtsSystem,
    director: RealmDirector,
    combatCb: CombatCallbacks,
    lootCb: LootCallbacks,
    sceneMgr: SceneManager,
    synth: PentatonicSynth
  ): boolean {
    const tid = save.equippedTreasures[slotIndex];
    if (!tid) return false;
    if (this.treasureCooldowns[slotIndex] > 0) return false;

    const def = TREASURES_DATA[tid];
    const stars = Math.max(1, Math.min(5, save.unlockedTreasures[tid] ?? 1));
    const starMult = 1 + (stars - 1) * 0.22;
    const baseDmg = 115 * arts.getGlobalDamageMult(player.root, player.rootLevel) * starMult;
    const px = player.x;
    const pz = player.z;

    this.treasureCooldowns[slotIndex] = this.treasureMaxCooldowns[slotIndex];
    sceneMgr.triggerShockwave(px, pz, 0.036);
    sceneMgr.triggerCinemaClimax(0.32, 0.72);
    synth.playBreakthrough();

    const hurtArea = (rad: number, dmg: number, school: "sword" | "array" | "thunder" | "fire", knock: number, slow = 0, slowSec = 0) => {
      const hits = horde.grid.queryRadius(px, pz, rad, this.queryBuf);
      for (let i = 0; i < hits.length; i++) {
        const idx = hits[i];
        const m = horde.monsters[idx];
        if (!m || !m.active || m.dissolve > 0) continue;
        const dx = m.x - px;
        const dz = m.z - pz;
        const d = Math.hypot(dx, dz) || 1;
        horde.damageMonster(idx, dmg, school, (dx / d) * knock, (dz / d) * knock, combatCb.onKill, true, tid);
        if (slow > 0 && m.active && m.dissolve === 0) {
          m.slowFactor = Math.max(m.slowFactor, slow);
          m.slowTimer = Math.max(m.slowTimer, slowSec);
        }
      }
      const boss = combatCb.getBossTarget();
      if (boss.active && Math.hypot(boss.x - px, boss.z - pz) <= rad + boss.radius) {
        combatCb.onBossDamage(dmg * 1.15, school, tid);
      }
    };

    switch (tid) {
      case "sword_box": {
        // 12青金灵剑贯落 + 35%剑意
        player.swordIntent = Math.min(1, player.swordIntent + 0.35);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const r = k % 2 === 0 ? 5.2 : 8.8;
          arts.spawnSkySword(
            px + Math.cos(a) * r,
            pz + Math.sin(a) * r,
            24,
            Math.sin(a) * 0.14,
            -Math.cos(a) * 0.14,
            a,
            1.65,
            k * 0.03,
            0.16,
            0.75,
            0.35,
            baseDmg * 0.72,
            3.8,
            "#65E6DE",
            k === 0,
            tid
          );
        }
        lootCb.onNotice(`祭出「${def.name}」· 万剑齐发！`, 2.2);
        break;
      }
      case "devour_gourd": {
        // Pull vortex + karma fire blast + heal pill + full loot vacuum!
        const pulled = horde.grid.queryRadius(px, pz, 16, this.queryBuf);
        for (let i = 0; i < pulled.length; i++) {
          const m = horde.monsters[pulled[i]];
          if (!m || !m.active || m.dissolve > 0) continue;
          m.x += (px - m.x) * 0.58;
          m.z += (pz - m.z) * 0.58;
        }
        hurtArea(9.5, baseDmg * 1.25, "fire", 4, 0.35, 1.5);
        arts.spawnBloomLotus(1, px, 0.18, pz, 9.5, 0.85, "#E06834", 1.2);
        horde.spawnOrb(px + 1.2, pz, 18, Math.round(player.maxHp * 0.22));
        this.vacuumAll(save, lootCb);
        lootCb.onNotice(`祭出「${def.name}」· 吞天吸宝！`, 2.2);
        break;
      }
      case "heaven_seal": {
        // Colossal golden seal impact + 3.5s heavy slow
        arts.spawnBloomLotus(3, px, 0.2, pz, 13.5, 1.05, "#F0C848", 0.9);
        arts.spawnSkySword(px, pz - 1.5, 28, 0, 0, 0, 4.8, 0, 0.2, 0.95, 0.4, baseDmg * 1.9, 11.5, "#F0C848", true, tid);
        hurtArea(13.0, baseDmg * 1.55, "array", 18, 0.65, 3.5);
        lootCb.onNotice(`祭出「${def.name}」· 番天镇岳！`, 2.2);
        break;
      }
      case "asura_banner": {
        // 6s +38% dmg aura + blood lotus
        this.asuraBannerTimer = 6.0;
        arts.spawnBloomLotus(1, px, 0.2, pz, 8.2, 1.15, "#C83238", 1.5);
        hurtArea(8.5, baseDmg * 0.95, "fire", 10);
        lootCb.onNotice(`祭出「${def.name}」· 修罗血阵（6s全伤+38%）`, 2.4);
        break;
      }
      case "thunder_drum": {
        // 8 forked divine lightning strikes
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r = 4.5 + (k % 2) * 4.5;
          const tx = px + Math.cos(a) * r;
          const tz = pz + Math.sin(a) * r;
          arts.lightningBolts.push({
            x1: tx + (Math.random() - 0.5) * 2,
            y1: 27,
            z1: tz,
            x2: tx,
            y2: 0.2,
            z2: tz,
            color: "#D0B4FF",
            life: 0.65,
            maxLife: 0.65,
            width: 0.95,
            isDivine: true,
            hasForks: true,
          });
          arts.spawnBloomLotus(4, tx, 0.16, tz, 4.2, 0.65, "#C8AEFF", 1.0);
        }
        hurtArea(14.0, baseDmg * 1.35, "thunder", 8, 0.3, 1.4);
        sceneMgr.triggerThunderFlash(0.32);
        lootCb.onNotice(`祭出「${def.name}」· 八方雷罚！`, 2.2);
        break;
      }
      case "frost_mirror": {
        // Freeze 15u for 4s + clear enemy projectiles + 2.2s invuln
        this.frostMirrorTimer = 2.2;
        player.invulnTimer = Math.max(player.invulnTimer, 2.2);
        while (director.enemyProjectiles.length > 0) {
          director.enemyProjectiles.pop();
        }
        arts.spawnBloomLotus(0, px, 0.18, pz, 14.5, 1.0, "#7CCBFF", 0.6);
        hurtArea(15.0, baseDmg * 0.95, "sword", 12, 0.85, 4.0);
        lootCb.onNotice(`祭出「${def.name}」· 玄冰封界！`, 2.2);
        break;
      }
      case "jade_lotus_seat": {
        // +45% heal + full intent + 3-ring cyan lotus blades
        player.heal(player.maxHp * 0.45);
        player.grantFullIntent();
        arts.spawnBloomLotus(0, px, 0.18, pz, 10.5, 1.1, "#4AE0C4", 1.2);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          arts.projectiles.push({
            active: true,
            kind: "lotus_blade",
            x: px,
            z: pz,
            vx: Math.cos(a) * 16,
            vz: Math.sin(a) * 16,
            radius: 1.45,
            life: 0.95,
            maxLife: 0.95,
            damage: baseDmg * 0.72,
            angle: a,
            color: "#52DFC6",
            pierce: 8,
            source: tid,
            hitIds: new Set<number>(),
          });
        }
        lootCb.onNotice(`祭出「${def.name}」· 青莲回春！`, 2.2);
        break;
      }
      case "donghuang_bell": {
        // 3.2s golden invulnerability + expanding shockwaves
        this.bellInvulnTimer = 3.2;
        player.invulnTimer = Math.max(player.invulnTimer, 3.2);
        arts.spawnBloomLotus(3, px, 0.2, pz, 12.0, 1.25, "#F6D468", 1.1);
        hurtArea(12.5, baseDmg * 1.4, "array", 24, 0.45, 2.0);
        lootCb.onNotice(`祭出「${def.name}」· 东皇无敌金钟（3.2s）`, 2.4);
        break;
      }
      case "zhuxian_scroll": {
        // 4 cardinal colossal execution swords + thunder storm
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
          const sx = px + Math.cos(a) * 7.2;
          const sz = pz + Math.sin(a) * 7.2;
          arts.spawnSkySword(sx, sz, 28, 0.08 * Math.sin(a), -0.08 * Math.cos(a), a, 4.2, k * 0.05, 0.18, 1.0, 0.4, baseDmg * 1.45, 8.5, k % 2 === 0 ? "#E85440" : "#F0C848", true, tid);
        }
        hurtArea(15.5, baseDmg * 1.75, "sword", 16);
        sceneMgr.triggerThunderFlash(0.28);
        lootCb.onNotice(`祭出「${def.name}」· 诛仙四剑绝阵！`, 2.4);
        break;
      }
      case "hongmeng_pagoda": {
        // Triple sword/meteor/thunder cataclysm + refresh dash + 6s +45% dmg
        this.pagodaBuffTimer = 6.0;
        player.dashCooldown = 0;
        player.grantFullIntent();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const tx = px + Math.cos(a) * 8.0;
          const tz = pz + Math.sin(a) * 8.0;
          arts.spawnSkySword(tx, tz, 26, 0, 0, a, 2.6, k * 0.04, 0.16, 0.9, 0.35, baseDmg * 1.1, 5.6, "#F5D77A", k === 0, tid);
          arts.spawnMeteor(tx - 6, 22, tz - 5, tx, tz, 4.8, baseDmg * 0.95, true, tid);
        }
        arts.spawnBloomLotus(3, px, 0.22, pz, 14.5, 1.3, "#F5D77A", 1.3);
        hurtArea(16.0, baseDmg * 2.0, "array", 20);
        sceneMgr.triggerThunderFlash(0.36);
        lootCb.onNotice(`祭出「${def.name}」· 鸿蒙造化开天！`, 2.6);
        break;
      }
    }
    return true;
  }
}
