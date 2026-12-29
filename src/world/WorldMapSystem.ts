import { getStageDef } from "../data/stagesData";
import {
  SECRET_REALM_THEMES,
  STAGE_REGION_NAMES,
  TOWN_NPCS,
  TOWN_PORTAL_POS,
  TOWN_RADIUS,
} from "../data/worldContentData";
import type {
  BreakableProp,
  InteractTargetHud,
  MapChest,
  MapObstacle,
  MapOverlayData,
  MapRegion,
  NpcId,
  RunKind,
  SaveData,
  SecretRealmId,
  StageId,
  TerrainPlatform,
} from "../types";

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class WorldMapSystem {
  isTown = true;
  stageId: StageId = "terrace";
  secretRealmId: SecretRealmId | null = null;
  platforms: TerrainPlatform[] = [];
  obstacles: MapObstacle[] = [];
  regions: MapRegion[] = [];
  chests: MapChest[] = [];
  breakables: BreakableProp[] = [];
  bossAltarPos: { x: number; z: number } | null = null;
  portalPos: { x: number; z: number } | null = null;
  currentRegionName = "云深仙镇 · 中央广场";

  get chestsOpened(): number {
    let n = 0;
    for (const c of this.chests) if (c.opened) n += 1;
    return n;
  }

  get breakablesBroken(): number {
    let n = 0;
    for (const b of this.breakables) if (b.broken) n += 1;
    return n;
  }

  buildTown(): void {
    this.isTown = true;
    this.stageId = "terrace";
    this.secretRealmId = null;
    this.portalPos = { x: TOWN_PORTAL_POS.x, z: TOWN_PORTAL_POS.z };
    this.bossAltarPos = null;
    this.chests = [];
    this.breakables = [];

    this.platforms = [
      {
        id: "town_portal_dais",
        name: "山门传送台",
        x: 0,
        z: -25.5,
        rx: 10.5,
        rz: 7.0,
        height: 0.95,
        rampLen: 5.5,
        accentColor: "#2B7A78",
      },
      {
        id: "town_forge_deck",
        name: "炼器石坪",
        x: -20.5,
        z: -2,
        rx: 7.5,
        rz: 8.5,
        height: 0.35,
        rampLen: 3.5,
        accentColor: "#C86428",
      },
      {
        id: "town_library_deck",
        name: "藏经玉阶",
        x: 20.5,
        z: -2,
        rx: 7.5,
        rz: 8.5,
        height: 0.35,
        rampLen: 3.5,
        accentColor: "#3B7BA8",
      },
    ];

    // Solid architectural pillars & stations flanking each NPC cleanly (center plaza fully walkable!)
    this.obstacles = [
      // South entry low flanking lantern pillars keeping town arrival unobstructed
      { id: "tw_paifang_l", kind: "pillar", x: -9.5, z: 22.0, radius: 1.2, height: 4.4, hasLantern: true, color: "#D6AE45" },
      { id: "tw_paifang_r", kind: "pillar", x: 9.5, z: 22.0, radius: 1.2, height: 4.4, hasLantern: true, color: "#D6AE45" },
      // North portal gateway arch flanking the raised dais
      { id: "tw_gate_l", kind: "arch_post", x: -8.0, z: -31.0, radius: 1.6, height: 9.2, hasArch: true, archSpan: 16.0, archRotY: 0, hasLantern: true, color: "#43BCB6" },
      { id: "tw_gate_r", kind: "arch_post", x: 8.0, z: -31.0, radius: 1.6, height: 9.2, hasLantern: true, color: "#43BCB6" },
      // West Forge station behind Smith Ouye (-17, -2)
      { id: "tw_forge", kind: "forge", x: -23.5, z: -2.0, radius: 2.2, height: 3.6, hasLantern: true, color: "#E06D32" },
      { id: "tw_forge_p1", kind: "pavilion_post", x: -23.0, z: -7.2, radius: 1.2, height: 6.2, color: "#C86428" },
      { id: "tw_forge_p2", kind: "pavilion_post", x: -23.0, z: 3.2, radius: 1.2, height: 6.2, color: "#C86428" },
      // East Scripture Pavilion behind Keeper Qingwei (17, -2)
      { id: "tw_lib_p1", kind: "pavilion_post", x: 23.0, z: -7.2, radius: 1.25, height: 7.2, hasLantern: true, color: "#3B7BA8" },
      { id: "tw_lib_p2", kind: "pavilion_post", x: 23.0, z: 3.2, radius: 1.25, height: 7.2, hasLantern: true, color: "#3B7BA8" },
      { id: "tw_lib_wall", kind: "wall", x: 25.0, z: -2.0, radius: 2.0, width: 1.6, depth: 11.0, height: 4.8, color: "#3B7BA8" },
      // Southwest Alchemy garden corner behind Qinglian (-14.5, 11.5)
      { id: "tw_alch_p1", kind: "pillar", x: -20.0, z: 14.2, radius: 1.35, height: 4.6, hasLantern: true, color: "#2C9688" },
      // Courtyard flanking lantern pillars
      { id: "tw_lan_nw", kind: "pillar", x: -11.5, z: -15.0, radius: 1.1, height: 4.4, hasLantern: true, color: "#D9B24C" },
      { id: "tw_lan_ne", kind: "pillar", x: 11.5, z: -15.0, radius: 1.1, height: 4.4, hasLantern: true, color: "#D9B24C" },
      { id: "tw_lan_se", kind: "pillar", x: 14.5, z: 12.0, radius: 1.2, height: 4.6, hasLantern: true, color: "#D9B24C" },
    ];

    this.regions = [
      { id: "tw_plaza", name: "云深仙镇 · 中央广场", x: 0, z: 0, radius: 26, discovered: true },
      { id: "tw_gate", name: "云深仙镇 · 山门传送台", x: 0, z: -25.5, radius: 16, discovered: true },
      { id: "tw_west", name: "欧冶炼器坊", x: -19, z: -2, radius: 14, discovered: true },
      { id: "tw_east", name: "清微藏经阁", x: 19, z: -2, radius: 14, discovered: true },
    ];
    this.currentRegionName = "云深仙镇 · 中央广场";
  }

  buildExpedition(stageId: StageId, runKind: RunKind, secretRealmId?: SecretRealmId): void {
    this.isTown = false;
    this.stageId = stageId;
    this.secretRealmId = runKind === "secret_realm" ? secretRealmId ?? "beast_blood_pool" : null;
    this.portalPos = null;
    const rng = seeded(hashStr(`${stageId}:${runKind}:${this.secretRealmId ?? ""}`));
    const stageDef = getStageDef(stageId);
    const theme = this.secretRealmId ? SECRET_REALM_THEMES[this.secretRealmId] : null;
    const accent = theme?.archAccentColor ?? stageDef.accentColor;
    const rNames = STAGE_REGION_NAMES[stageId] ?? ["南山古道", "西麓秘营", "东崖宝台", "北极神坛"];

    this.platforms = [
      {
        id: "plat_north_boss",
        name: rNames[3],
        x: 0,
        z: -56,
        rx: 16,
        rz: 12.5,
        height: 1.15,
        rampLen: 6.0,
        accentColor: accent,
      },
      {
        id: "plat_west_elite",
        name: rNames[1],
        x: -56,
        z: -8,
        rx: 13,
        rz: 11,
        height: 0.85,
        rampLen: 5.5,
        accentColor: accent,
      },
      {
        id: "plat_east_treasure",
        name: rNames[2],
        x: 56,
        z: -8,
        rx: 13,
        rz: 11,
        height: 0.85,
        rampLen: 5.5,
        accentColor: accent,
      },
    ];

    this.bossAltarPos = runKind === "campaign" ? { x: 0, z: -60 } : null;

    const obstacles: MapObstacle[] = [
      // Paifang gate framing entry to North Boss Sanctum (kept wide & clear of spawn)
      { id: "ob_n_gate_l", kind: "arch_post", x: -8.5, z: -36.5, radius: 1.6, height: 8.8, hasArch: true, archSpan: 17.0, archRotY: 0, hasLantern: true, color: accent },
      { id: "ob_n_gate_r", kind: "arch_post", x: 8.5, z: -36.5, radius: 1.6, height: 8.8, hasLantern: true, color: accent },
      // Sanctum back colonnade
      { id: "ob_n_col_l", kind: "pillar", x: -13.0, z: -65.0, radius: 1.45, height: 7.4, hasLantern: true, color: accent },
      { id: "ob_n_col_r", kind: "pillar", x: 13.0, z: -65.0, radius: 1.45, height: 7.4, hasLantern: true, color: accent },
      // West Elite Courtyard flanking ruins
      { id: "ob_w_post_a", kind: "arch_post", x: -41.5, z: -16.5, radius: 1.5, height: 7.6, hasArch: true, archSpan: 16.0, archRotY: Math.PI / 2, hasLantern: true, color: accent },
      { id: "ob_w_post_b", kind: "arch_post", x: -41.5, z: -0.5, radius: 1.5, height: 7.6, color: accent },
      { id: "ob_w_wall", kind: "wall", x: -69.0, z: -8.0, radius: 2.2, width: 2.2, depth: 11.5, height: 4.5, color: accent },
      // East Treasure Terrace flanking pillars
      { id: "ob_e_post_a", kind: "arch_post", x: 41.5, z: -16.5, radius: 1.5, height: 7.6, hasArch: true, archSpan: 16.0, archRotY: Math.PI / 2, hasLantern: true, color: accent },
      { id: "ob_e_post_b", kind: "arch_post", x: 41.5, z: -0.5, radius: 1.5, height: 7.6, color: accent },
      { id: "ob_e_wall", kind: "wall", x: 69.0, z: -8.0, radius: 2.2, width: 2.2, depth: 11.5, height: 4.5, color: accent },
      // Mid-ring scenic crags / pillars creating real tactical cover & lanes
      { id: "ob_mid_sw", kind: "crag", x: -29, z: 24, radius: 2.4, height: 5.2, color: accent },
      { id: "ob_mid_se", kind: "crag", x: 29, z: 24, radius: 2.4, height: 5.2, color: accent },
      { id: "ob_mid_nw", kind: "pillar", x: -28, z: -28, radius: 1.9, height: 6.4, hasLantern: true, color: accent },
      { id: "ob_mid_ne", kind: "pillar", x: 28, z: -28, radius: 1.9, height: 6.4, hasLantern: true, color: accent },
      // Outer landmark walls (well away from verify coords (96, -72) and (137.5, 0)!)
      { id: "ob_out_s1", kind: "crag", x: -18, z: 54, radius: 2.8, height: 6.2, color: accent },
      { id: "ob_out_s2", kind: "crag", x: 18, z: 54, radius: 2.8, height: 6.2, color: accent },
      { id: "ob_out_nw", kind: "wall", x: -64, z: -64, radius: 2.6, width: 10.5, depth: 2.4, height: 5.0, color: accent },
      { id: "ob_out_ne", kind: "crag", x: 54, z: -68, radius: 2.6, height: 6.0, color: accent },
      { id: "ob_out_e", kind: "pillar", x: 86, z: 24, radius: 2.1, height: 6.8, hasLantern: true, color: accent },
      { id: "ob_out_w", kind: "pillar", x: -86, z: 24, radius: 2.1, height: 6.8, hasLantern: true, color: accent },
    ];
    this.obstacles = obstacles;

    this.regions = [
      { id: "reg_entry", name: rNames[0], x: 0, z: 0, radius: 34, discovered: true },
      { id: "reg_west", name: rNames[1], x: -56, z: -8, radius: 28, discovered: false },
      { id: "reg_east", name: rNames[2], x: 56, z: -8, radius: 28, discovered: false },
      { id: "reg_north", name: rNames[3], x: 0, z: -56, radius: 29, discovered: false },
    ];

    this.chests = [
      {
        id: "chest_east_jade",
        tier: "jade",
        name: "仙玉秘宝箱",
        x: 56,
        y: this.getTerrainHeight(56, -8),
        z: -8,
        opened: false,
        color: "#3DC8B8",
      },
      {
        id: "chest_west_gilt",
        tier: "gilt",
        name: "鎏金古宝箱",
        x: -56,
        y: this.getTerrainHeight(-56, -8),
        z: -8,
        opened: false,
        color: "#E0B44A",
      },
      {
        id: "chest_approach_wood",
        tier: "wood",
        name: "青铜剑匣",
        x: 11.5,
        y: this.getTerrainHeight(11.5, -16),
        z: -16,
        opened: false,
        color: "#C48A48",
      },
    ];

    const breakKind: BreakableProp["kind"] =
      stageDef.world === "demon"
        ? "demon_crystal"
        : stageDef.world === "divine"
          ? "spirit_ore"
          : stageId === "sword_tomb"
            ? "sword_cask"
            : "alchemy_urn";
    const breakColor =
      breakKind === "demon_crystal"
        ? "#D94C68"
        : breakKind === "spirit_ore"
          ? "#F0C858"
          : breakKind === "sword_cask"
            ? "#C88E4A"
            : "#4BA89E";

    const breakCoords: Array<[number, number]> = [
      [-9.5, -7.5],
      [9.8, -6.8],
      [-14.5, 9.2],
      [15.2, 10.4],
      [-24.0, -4.5],
      [24.0, -4.5],
      [-35.0, -14.0],
      [35.0, -14.0],
      [-49.0, -12.0],
      [-61.0, -4.0],
      [49.0, -12.0],
      [61.0, -4.0],
      [-11.0, -46.0],
      [11.0, -46.0],
      [-6.5, -24.0],
      [6.5, -24.0],
    ];
    this.breakables = breakCoords.map(([bx, bz], i) => {
      const jitterX = bx + (rng() - 0.5) * 1.4;
      const jitterZ = bz + (rng() - 0.5) * 1.4;
      return {
        id: `brk_${i}`,
        kind: breakKind,
        x: jitterX,
        y: this.getTerrainHeight(jitterX, jitterZ),
        z: jitterZ,
        radius: 1.05,
        broken: false,
        color: breakColor,
      };
    });

    this.currentRegionName = rNames[0];
  }

  getTerrainHeight(x: number, z: number): number {
    let bestH = 0;
    for (const p of this.platforms) {
      const dx = Math.abs(x - p.x);
      if (dx > p.rx) continue;
      // Flat top area
      if (z >= p.z - p.rz && z <= p.z + p.rz) {
        if (p.height > bestH) bestH = p.height;
        continue;
      }
      // Smooth south stair ramp (z increases toward +Z)
      const rampStart = p.z + p.rz;
      const rampEnd = rampStart + p.rampLen;
      if (z > rampStart && z <= rampEnd && dx <= Math.min(p.rx * 0.72, 6.2)) {
        const t = 1 - (z - rampStart) / p.rampLen;
        const smoothT = t * t * (3 - 2 * t);
        const h = p.height * smoothT;
        if (h > bestH) bestH = h;
      }
    }
    return bestH;
  }

  resolveCollision(x: number, z: number, entityRadius = 0.65): { x: number; z: number; collided: boolean } {
    let cx = x;
    let cz = z;
    let collided = false;
    for (const ob of this.obstacles) {
      if (ob.kind === "wall" && ob.width && ob.depth) {
        const hx = ob.width * 0.5;
        const hz = ob.depth * 0.5;
        const nearestX = Math.max(ob.x - hx, Math.min(ob.x + hx, cx));
        const nearestZ = Math.max(ob.z - hz, Math.min(ob.z + hz, cz));
        const dx = cx - nearestX;
        const dz = cz - nearestZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < entityRadius * entityRadius) {
          collided = true;
          const d = Math.sqrt(dSq);
          if (d > 0.0001) {
            const push = entityRadius - d;
            cx += (dx / d) * push;
            cz += (dz / d) * push;
          } else {
            cx += cx >= ob.x ? hx + entityRadius : -(hx + entityRadius);
          }
        }
      } else {
        const minR = ob.radius + entityRadius;
        const dx = cx - ob.x;
        const dz = cz - ob.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR) {
          collided = true;
          const d = Math.sqrt(dSq);
          const nx = d > 0.0001 ? dx / d : 1;
          const nz = d > 0.0001 ? dz / d : 0;
          cx = ob.x + nx * minR;
          cz = ob.z + nz * minR;
        }
      }
    }
    if (this.isTown) {
      const r = Math.hypot(cx, cz);
      const maxR = TOWN_RADIUS - 2.6;
      if (r > maxR) {
        cx *= maxR / r;
        cz *= maxR / r;
      }
    }
    return { x: cx, z: cz, collided };
  }

  updateRegion(px: number, pz: number): string | null {
    let enteredRegion: string | null = null;
    let closestName = this.currentRegionName;
    let bestD = Infinity;
    for (const reg of this.regions) {
      const d = Math.hypot(px - reg.x, pz - reg.z);
      if (d <= reg.radius && d < bestD) {
        bestD = d;
        closestName = reg.name;
        if (!reg.discovered) {
          reg.discovered = true;
          enteredRegion = reg.name;
        }
      }
    }
    this.currentRegionName = closestName;
    return enteredRegion;
  }

  hitBreakablesInRadius(x: number, z: number, radius: number): BreakableProp[] {
    if (this.isTown || this.breakables.length === 0) return [];
    const hit: BreakableProp[] = [];
    for (const b of this.breakables) {
      if (b.broken) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d <= radius + b.radius) {
        b.broken = true;
        hit.push(b);
      }
    }
    return hit;
  }

  openChestById(id: string): MapChest | null {
    const c = this.chests.find((it) => it.id === id && !it.opened);
    if (!c) return null;
    c.opened = true;
    return c;
  }

  findNearestInteractable(
    px: number,
    pz: number,
    bossActive: boolean,
    canSummonBoss: boolean
  ): InteractTargetHud | null {
    if (this.isTown) {
      let best: InteractTargetHud | null = null;
      let bestD = 5.4;
      for (const npc of TOWN_NPCS) {
        const d = Math.hypot(px - npc.x, pz - npc.z);
        if (d < bestD) {
          bestD = d;
          best = {
            id: npc.id,
            kind: "npc",
            label: `${npc.name} · ${npc.title}`,
            subLabel: npc.actionLabel ?? "交谈与主线任务",
            color: npc.color,
          };
        }
      }
      if (this.portalPos) {
        const pd = Math.hypot(px - this.portalPos.x, pz - this.portalPos.z);
        if (pd < 6.2 && pd < bestD + 0.6) {
          return {
            id: "town_portal",
            kind: "portal",
            label: "山门传送阵",
            subLabel: "开启主线征途 / 试炼秘境",
            color: "#43BCB6",
          };
        }
      }
      return best;
    }

    // Combat exploration interactables: unopened chests & boss altar bell
    let bestChest: MapChest | null = null;
    let bestChestD = 4.6;
    for (const c of this.chests) {
      if (c.opened) continue;
      const d = Math.hypot(px - c.x, pz - c.z);
      if (d < bestChestD) {
        bestChestD = d;
        bestChest = c;
      }
    }
    if (bestChest) {
      return {
        id: bestChest.id,
        kind: "chest",
        label: `开启 ${bestChest.name}`,
        subLabel: "爆出高品光柱与灵材",
        color: bestChest.color,
      };
    }

    if (this.bossAltarPos && !bossActive) {
      const bd = Math.hypot(px - this.bossAltarPos.x, pz - this.bossAltarPos.z);
      if (bd < 5.8) {
        return {
          id: "boss_altar",
          kind: "boss_altar",
          label: canSummonBoss ? "敲钟唤出首领" : "古钟祭坛（讨伐未满）",
          subLabel: canSummonBoss ? "直面章节镇守妖王" : "清扫更多妖潮后可敲钟",
          color: "#E0B244",
        };
      }
    }
    return null;
  }

  getOverlayData(questReady: boolean, hasActiveQuest: boolean): MapOverlayData {
    const elderBadge: "!" | "?" | undefined = questReady
      ? "?"
      : hasActiveQuest
        ? "!"
        : undefined;
    return {
      isTown: this.isTown,
      platforms: this.platforms.map((p) => ({ x: p.x, z: p.z, rx: p.rx, rz: p.rz, name: p.name })),
      obstacles: this.obstacles.map((o) => ({ x: o.x, z: o.z, radius: o.radius })),
      regions: this.regions.map((r) => ({ x: r.x, z: r.z, name: r.name, discovered: r.discovered })),
      chests: this.chests.map((c) => ({ x: c.x, z: c.z, opened: c.opened, tier: c.tier, color: c.color })),
      breakables: this.breakables.map((b) => ({ x: b.x, z: b.z, broken: b.broken })),
      npcs: this.isTown
        ? TOWN_NPCS.map((n) => ({
            id: n.id as NpcId,
            name: n.name,
            title: n.title,
            x: n.x,
            z: n.z,
            color: n.color,
            badge: n.id === "elder_xuanji" ? elderBadge : undefined,
          }))
        : [],
      portal: this.portalPos ? { ...this.portalPos } : null,
      bossAltar: this.bossAltarPos ? { ...this.bossAltarPos } : null,
    };
  }
}

export function isStageCompletedForSave(save: SaveData, stageId: StageId): boolean {
  return save.clearedChapters.includes(stageId);
}
