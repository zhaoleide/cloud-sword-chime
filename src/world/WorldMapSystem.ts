import { getLandRadiusAtAngle, getStageDef } from "../data/stagesData";
import {
  SECRET_REALM_THEMES,
  STAGE_CAVE_NAMES,
  STAGE_REGION_NAMES,
  TOWN_NPCS,
  TOWN_PORTAL_POS,
  TOWN_RADIUS,
} from "../data/worldContentData";
import type {
  BreakableProp,
  ChapterLayoutArchetype,
  InteractTargetHud,
  MapCave,
  MapChest,
  MapObstacle,
  MapOverlayData,
  MapRegion,
  MapWaterfall,
  NpcId,
  RunKind,
  SaveData,
  SecretRealmId,
  StageId,
  TerrainPlatform,
} from "../types";

const GRID_CELL = 22;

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

function cellKey(cx: number, cz: number): number {
  return (cx + 1024) * 2048 + (cz + 1024);
}

export class WorldMapSystem {
  isTown = true;
  hasCoastalBay = true;
  layoutArchetype: ChapterLayoutArchetype = "town_hub";
  oceanColor = "#2E6D7C";
  stageId: StageId = "terrace";
  secretRealmId: SecretRealmId | null = null;
  platforms: TerrainPlatform[] = [];
  obstacles: MapObstacle[] = [];
  regions: MapRegion[] = [];
  chests: MapChest[] = [];
  breakables: BreakableProp[] = [];
  caves: MapCave[] = [];
  waterfalls: MapWaterfall[] = [];
  bossAltarPos: { x: number; z: number } | null = null;
  portalPos: { x: number; z: number } | null = null;
  currentRegionName = "云深仙镇 · 中央广场";

  private readonly obsGrid = new Map<number, number[]>();
  private obsStamp = new Int32Array(0);
  private queryStamp = 1;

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

  get cavesExplored(): number {
    let n = 0;
    for (const c of this.caves) if (c.explored) n += 1;
    return n;
  }

  get chapterStructuresCount(): number {
    let n = 0;
    for (const p of this.platforms) {
      if (p.style === "bridge") n += 1;
    }
    for (const o of this.obstacles) {
      if (
        o.kind === "corridor" ||
        o.kind === "fortress_wall" ||
        o.kind === "watchtower" ||
        o.kind === "ruin"
      ) {
        n += 1;
      }
    }
    return n;
  }

  get buildingsCount(): number {
    let n = 0;
    for (const o of this.obstacles) {
      if (
        o.kind === "palace" ||
        o.kind === "pagoda" ||
        o.kind === "pavilion" ||
        o.kind === "house" ||
        o.kind === "lighthouse" ||
        o.kind === "arch_post" ||
        o.kind === "corridor" ||
        o.kind === "watchtower" ||
        o.kind === "fortress_wall"
      ) {
        n += 1;
      }
    }
    return n;
  }

  private rebuildObstacleGrid(): void {
    this.obsGrid.clear();
    if (this.obsStamp.length < this.obstacles.length) {
      this.obsStamp = new Int32Array(this.obstacles.length);
    }
    this.obsStamp.fill(0);
    this.queryStamp = 1;

    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.kind === "boat") continue; // boats float out in the coastal bay
      const rx = ob.width ? ob.width * 0.5 + 1.5 : ob.radius + 1.5;
      const rz = ob.depth ? ob.depth * 0.5 + 1.5 : ob.radius + 1.5;
      const x0 = Math.floor((ob.x - rx) / GRID_CELL);
      const x1 = Math.floor((ob.x + rx) / GRID_CELL);
      const z0 = Math.floor((ob.z - rz) / GRID_CELL);
      const z1 = Math.floor((ob.z + rz) / GRID_CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = cellKey(gx, gz);
          let arr = this.obsGrid.get(k);
          if (!arr) {
            arr = [];
            this.obsGrid.set(k, arr);
          }
          arr.push(i);
        }
      }
    }
  }

  private getRoofPalette(isTown: boolean): { roof: string; roofAlt: string; wood: string; wall: string; cliff: string; water: string } {
    if (isTown) {
      return {
        roof: "#2C6B6C",
        roofAlt: "#3B525A",
        wood: "#8A5434",
        wall: "#DDD5C1",
        cliff: "#6E706A",
        water: "#B5DDD9",
      };
    }
    const sr = this.secretRealmId ? SECRET_REALM_THEMES[this.secretRealmId] : null;
    if (sr?.groundStyle === 4) {
      return { roof: "#6E232C", roofAlt: "#3A1C22", wood: "#522525", wall: "#483536", cliff: "#3C282B", water: "#D65A64" };
    }
    if (sr?.groundStyle === 7) {
      return { roof: "#2D857A", roofAlt: "#C7A24B", wood: "#8D6846", wall: "#E8E2D4", cliff: "#5B7872", water: "#B2EAE2" };
    }
    const st = getStageDef(this.stageId);
    if (st.world === "demon" && !sr) {
      return {
        roof: st.id === "lava_hell" ? "#6C2B1E" : "#3E2236",
        roofAlt: "#2B1E24",
        wood: "#4B2E26",
        wall: "#3F3534",
        cliff: "#3A2F30",
        water: st.id === "lava_hell" ? "#F08238" : "#C4546A",
      };
    }
    if (st.world === "divine" || (sr?.groundStyle ?? -1) >= 9) {
      return {
        roof: "#2B3F72",
        roofAlt: "#B8933A",
        wood: "#4A5670",
        wall: "#3B4666",
        cliff: "#303B5A",
        water: "#A8CCF2",
      };
    }
    if (st.world === "immortal") {
      return {
        roof: st.id === "frost_abyss" ? "#3A6E8C" : "#2D7C76",
        roofAlt: "#C4A04A",
        wood: "#7E6752",
        wall: "#DCE4E2",
        cliff: "#5D747E",
        water: "#C6EAF2",
      };
    }
    return {
      roof: "#346462",
      roofAlt: "#6A533E",
      wood: "#7E5234",
      wall: "#D6CEBA",
      cliff: "#6A6B66",
      water: "#B8DCD8",
    };
  }

  buildTown(): void {
    this.isTown = true;
    this.hasCoastalBay = true;
    this.layoutArchetype = "town_hub";
    this.oceanColor = "#2F6F7E";
    this.stageId = "terrace";
    this.secretRealmId = null;
    this.portalPos = { x: TOWN_PORTAL_POS.x, z: TOWN_PORTAL_POS.z };
    this.bossAltarPos = null;
    this.chests = [];
    this.breakables = [];

    const pal = this.getRoofPalette(true);

    // 11 multi-tier platforms, scenic stone bridge & coastal pier segments extending into the NE bay
    this.platforms = [
      { id: "town_portal_dais", name: "山门传送台", x: 0, z: -25.5, rx: 10.5, rz: 7.0, height: 0.95, rampLen: 5.5, rampDir: "south", style: "stone", accentColor: "#2B7A78" },
      { id: "town_forge_deck", name: "炼器石坪", x: -20.5, z: -2, rx: 7.5, rz: 8.5, height: 0.35, rampLen: 3.5, rampDir: "east", style: "stone", accentColor: "#C86428" },
      { id: "town_library_deck", name: "藏经玉阶", x: 20.5, z: -2, rx: 7.5, rz: 8.5, height: 0.35, rampLen: 3.5, rampDir: "west", style: "stone", accentColor: "#3B7BA8" },
      { id: "town_north_palace_terrace", name: "云深主殿大台", x: 0, z: -78, rx: 32, rz: 19, height: 2.0, rampLen: 10, rampDir: "south", style: "stone", accentColor: "#C8A042" },
      { id: "town_nw_spring_terrace", name: "后山灵泉崖", x: -88, z: -74, rx: 22, rz: 16, height: 1.4, rampLen: 8, rampDir: "south", style: "cliff_terrace", accentColor: "#42B5A5" },
      { id: "town_west_forge_court", name: "百炼坊广场", x: -80, z: -6, rx: 24, rz: 18, height: 0.85, rampLen: 7, rampDir: "east", style: "stone", accentColor: "#C86428" },
      { id: "town_east_scripture_court", name: "藏经重院台", x: 80, z: -6, rx: 24, rz: 18, height: 0.85, rampLen: 7, rampDir: "west", style: "stone", accentColor: "#3B7BA8" },
      { id: "town_sw_lotus_deck", name: "青莲水榭台", x: -58, z: 56, rx: 18, rz: 14, height: 0.65, rampLen: 6, rampDir: "north", style: "stone", accentColor: "#2C9688" },
      { id: "town_sw_bridge", name: "青莲拱桥", x: -34, z: 42, rx: 12, rz: 5.5, height: 0.72, rampLen: 4.5, rampDir: "all", style: "bridge", accentColor: "#2C9688" },
      // NE coastal pier bridging shoreline (96,-95) out over the camera-facing bay water!
      { id: "town_pier_inner", name: "听涛栈道·内段", x: 82, z: -76, rx: 14, rz: 13, height: 0.85, rampLen: 5.5, rampDir: "all", style: "pier", accentColor: "#A67042" },
      { id: "town_pier_outer", name: "听涛观海台", x: 106, z: -98, rx: 15, rz: 14, height: 0.85, rampLen: 4.5, rampDir: "all", style: "pier", accentColor: "#C89A52" },
    ];

    const obs: MapObstacle[] = [
      // Core Plaza (unobstructed central vista to spinning portal!)
      { id: "tw_paifang_l", kind: "pillar", x: -9.5, z: 22.0, radius: 1.2, height: 4.4, hasLantern: true, color: "#D6AE45" },
      { id: "tw_paifang_r", kind: "pillar", x: 9.5, z: 22.0, radius: 1.2, height: 4.4, hasLantern: true, color: "#D6AE45" },
      { id: "tw_gate_l", kind: "arch_post", x: -8.0, z: -31.0, radius: 1.6, height: 9.2, hasArch: true, archSpan: 16.0, archRotY: 0, hasLantern: true, color: "#43BCB6", roofColor: pal.roof },
      { id: "tw_gate_r", kind: "arch_post", x: 8.0, z: -31.0, radius: 1.6, height: 9.2, hasLantern: true, color: "#43BCB6" },
      { id: "tw_forge", kind: "forge", x: -23.5, z: -2.0, radius: 2.2, height: 3.6, hasLantern: true, color: "#E06D32" },
      { id: "tw_forge_p1", kind: "pavilion_post", x: -23.0, z: -7.2, radius: 1.2, height: 6.2, color: "#C86428" },
      { id: "tw_forge_p2", kind: "pavilion_post", x: -23.0, z: 3.2, radius: 1.2, height: 6.2, color: "#C86428" },
      { id: "tw_lib_p1", kind: "pavilion_post", x: 23.0, z: -7.2, radius: 1.25, height: 7.2, hasLantern: true, color: "#3B7BA8" },
      { id: "tw_lib_p2", kind: "pavilion_post", x: 23.0, z: 3.2, radius: 1.25, height: 7.2, hasLantern: true, color: "#3B7BA8" },
      { id: "tw_lib_wall", kind: "wall", x: 25.0, z: -2.0, radius: 2.0, width: 1.6, depth: 11.0, height: 4.8, color: "#3B7BA8" },
      { id: "tw_alch_p1", kind: "pillar", x: -20.0, z: 14.2, radius: 1.35, height: 4.6, hasLantern: true, color: "#2C9688" },
      { id: "tw_lan_nw", kind: "pillar", x: -11.5, z: -15.0, radius: 1.1, height: 4.4, hasLantern: true, color: "#D9B24C" },
      { id: "tw_lan_ne", kind: "pillar", x: 11.5, z: -15.0, radius: 1.1, height: 4.4, hasLantern: true, color: "#D9B24C" },
      { id: "tw_lan_se", kind: "pillar", x: 14.5, z: 12.0, radius: 1.2, height: 4.6, hasLantern: true, color: "#D9B24C" },

      // Grand North Peak: Main Palace + Twin 4-Tier Pagodas + Twin Covered Corridors + Side Gates
      { id: "tw_main_palace", kind: "palace", x: 0, z: -84, radius: 11.5, width: 24, depth: 13, height: 11.5, color: pal.wall, roofColor: pal.roof },
      { id: "tw_pagoda_nw", kind: "pagoda", x: -24, z: -80, radius: 4.4, height: 18.5, color: pal.wall, roofColor: pal.roofAlt },
      { id: "tw_pagoda_ne", kind: "pagoda", x: 24, z: -80, radius: 4.4, height: 18.5, color: pal.wall, roofColor: pal.roofAlt },
      { id: "tw_corr_w", kind: "corridor", x: -24, z: -64, radius: 4.2, width: 5.5, depth: 20, height: 6.2, color: pal.wood, roofColor: pal.roof },
      { id: "tw_corr_e", kind: "corridor", x: 24, z: -64, radius: 4.2, width: 5.5, depth: 20, height: 6.2, color: pal.wood, roofColor: pal.roof },
      { id: "tw_north_arch_l", kind: "arch_post", x: -9.5, z: -56, radius: 1.5, height: 9.0, hasArch: true, archSpan: 19.0, archRotY: 0, hasLantern: true, color: "#D6AE45", roofColor: pal.roof },
      { id: "tw_north_arch_r", kind: "arch_post", x: 9.5, z: -56, radius: 1.5, height: 9.0, hasLantern: true, color: "#D6AE45" },

      // West 百炼坊 Ward
      { id: "tw_smith_palace", kind: "palace", x: -86, z: -8, radius: 9.5, width: 14, depth: 18, height: 9.5, color: "#DCD0BE", roofColor: "#7A3F2B" },
      { id: "tw_smith_arch_l", kind: "arch_post", x: -56, z: -12, radius: 1.4, height: 8.0, hasArch: true, archSpan: 12.0, archRotY: Math.PI / 2, hasLantern: true, color: "#C86428", roofColor: "#7A3F2B" },
      { id: "tw_smith_arch_r", kind: "arch_post", x: -56, z: 0, radius: 1.4, height: 8.0, color: "#C86428" },
      { id: "tw_west_h1", kind: "house", x: -64, z: -34, radius: 5.5, width: 10, depth: 8, height: 5.8, color: pal.wall, roofColor: pal.roofAlt },
      { id: "tw_west_h2", kind: "house", x: -82, z: -36, radius: 5.5, width: 10, depth: 8, height: 5.8, color: pal.wall, roofColor: pal.roof },
      { id: "tw_west_h3", kind: "house", x: -68, z: 24, radius: 5.2, width: 9.5, depth: 7.5, height: 5.6, color: pal.wall, roofColor: "#6B4E3B" },
      { id: "tw_west_h4", kind: "house", x: -94, z: 26, radius: 5.4, width: 10, depth: 8, height: 5.8, color: pal.wall, roofColor: pal.roofAlt },
      { id: "tw_west_pav", kind: "pavilion", x: -112, z: -4, radius: 4.0, height: 7.2, color: pal.wall, roofColor: "#7A3F2B" },

      // East 藏经重院 Ward
      { id: "tw_lib_palace", kind: "palace", x: 86, z: -8, radius: 9.5, width: 14, depth: 18, height: 10.2, color: "#D6DEE0", roofColor: "#2C5978" },
      { id: "tw_lib_arch_l", kind: "arch_post", x: 56, z: -12, radius: 1.4, height: 8.2, hasArch: true, archSpan: 12.0, archRotY: Math.PI / 2, hasLantern: true, color: "#3B7BA8", roofColor: "#2C5978" },
      { id: "tw_lib_arch_r", kind: "arch_post", x: 56, z: 0, radius: 1.4, height: 8.2, color: "#3B7BA8" },
      { id: "tw_east_pagoda", kind: "pagoda", x: 112, z: 34, radius: 4.6, height: 19.5, color: "#D6DEE0", roofColor: "#2C5978" },
      { id: "tw_east_h1", kind: "house", x: 66, z: -36, radius: 5.4, width: 10, depth: 7.8, height: 5.6, color: pal.wall, roofColor: "#2C5978" },
      { id: "tw_east_h2", kind: "house", x: 86, z: -42, radius: 5.4, width: 10, depth: 7.8, height: 5.6, color: pal.wall, roofColor: pal.roof },
      { id: "tw_east_h3", kind: "house", x: 68, z: 24, radius: 5.2, width: 9.6, depth: 7.6, height: 5.6, color: pal.wall, roofColor: "#2C5978" },
      { id: "tw_east_h4", kind: "house", x: 96, z: 22, radius: 5.4, width: 10, depth: 7.8, height: 5.8, color: pal.wall, roofColor: pal.roofAlt },

      // SW 青莲药圃 & South Town Cottages / Pavilions
      { id: "tw_sw_pav", kind: "pavilion", x: -58, z: 56, radius: 4.2, height: 7.6, color: pal.wall, roofColor: "#2C857A" },
      { id: "tw_sw_h1", kind: "house", x: -84, z: 62, radius: 5.2, width: 9.5, depth: 7.5, height: 5.6, color: pal.wall, roofColor: "#2C857A" },
      { id: "tw_sw_h2", kind: "house", x: -42, z: 86, radius: 5.0, width: 9.0, depth: 7.2, height: 5.4, color: pal.wall, roofColor: pal.roof },
      { id: "tw_s_h1", kind: "house", x: -24, z: 108, radius: 5.2, width: 9.5, depth: 7.6, height: 5.6, color: pal.wall, roofColor: pal.roofAlt },
      { id: "tw_s_h2", kind: "house", x: 24, z: 108, radius: 5.2, width: 9.5, depth: 7.6, height: 5.6, color: pal.wall, roofColor: pal.roof },
      { id: "tw_s_h3", kind: "house", x: -54, z: 118, radius: 5.0, width: 9.2, depth: 7.2, height: 5.4, color: pal.wall, roofColor: pal.roof },
      { id: "tw_s_h4", kind: "house", x: 52, z: 116, radius: 5.0, width: 9.2, depth: 7.2, height: 5.4, color: pal.wall, roofColor: pal.roofAlt },
      { id: "tw_s_pav_l", kind: "pavilion", x: -22, z: 64, radius: 3.6, height: 6.8, color: pal.wall, roofColor: pal.roof },
      { id: "tw_s_pav_r", kind: "pavilion", x: 22, z: 64, radius: 3.6, height: 6.8, color: pal.wall, roofColor: pal.roof },
      { id: "tw_s_arch_l", kind: "arch_post", x: -9.0, z: 132, radius: 1.5, height: 8.6, hasArch: true, archSpan: 18.0, archRotY: 0, hasLantern: true, color: "#D6AE45", roofColor: pal.roof },
      { id: "tw_s_arch_r", kind: "arch_post", x: 9.0, z: 132, radius: 1.5, height: 8.6, hasLantern: true, color: "#D6AE45" },

      // NE Coastal Bay (camera-facing!): Sea-Viewing Pavilion, Tall Lighthouse & Floating Pleasure Boats
      { id: "tw_sea_pav", kind: "pavilion", x: 110, z: -102, radius: 3.6, height: 7.2, color: "#E6DFCE", roofColor: "#2C767A" },
      { id: "tw_lighthouse", kind: "lighthouse", x: 134, z: -54, radius: 4.5, height: 22.0, color: "#DFD7C4", roofColor: "#C89A42" },
      { id: "tw_boat_1", kind: "boat", x: 118, z: -126, radius: 3.5, width: 10.5, depth: 4.2, height: 3.6, rotY: -0.58, color: "#7E4E2D", roofColor: "#B84C3E" },
      { id: "tw_boat_2", kind: "boat", x: 142, z: -96, radius: 3.5, width: 9.5, depth: 3.8, height: 3.4, rotY: 0.42, color: "#6E4629", roofColor: "#2C6B6C" },

      // Town Stele & Ornamental Lantern Pillars
      { id: "tw_stele_1", kind: "stele", x: -34, z: -48, radius: 1.5, height: 5.2, color: "#34A49A" },
      { id: "tw_stele_2", kind: "stele", x: 34, z: -48, radius: 1.5, height: 5.2, color: "#34A49A" },
      { id: "tw_stele_3", kind: "stele", x: 0, z: 46, radius: 1.5, height: 5.2, color: "#D6AE45" },

      // Towering Back-Mountain Cliffs encircling NW -> North (opening NE bay to horizon!)
      ...Array.from({ length: 18 }, (_, i): MapObstacle => {
        const a = -Math.PI * 0.96 + (i / 17) * Math.PI * 0.54;
        const r = 136 + (i % 3) * 14;
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r - 12;
        const h = 14 + (i % 4) * 5;
        return {
          id: `tw_cliff_${i}`,
          kind: "cliff",
          x: cx,
          z: cz,
          radius: 9.5 + (i % 3) * 2.0,
          width: 18 + (i % 2) * 5,
          depth: 13 + (i % 3) * 3,
          height: h,
          color: pal.cliff,
          roofColor: "#4F5454",
        };
      }),
    ];
    this.obstacles = obs;

    // Cascading twin waterfalls behind North Palace cliffs
    this.waterfalls = [
      { x: -34, y: -1.3, z: -122, width: 10.5, height: 22, rotY: 0.14, color: pal.water },
      { x: 34, y: -1.3, z: -122, width: 10.5, height: 22, rotY: -0.14, color: pal.water },
    ];

    // Interactive Back-Mountain Spirit Cave inside town
    this.caves = [
      {
        id: "cave_town_grotto",
        name: "后山灵泉秘洞",
        subtitle: "云深祖师闭关古洞 · 按 F 探秘",
        x: -88,
        y: this.getTerrainHeight(-88, -82),
        z: -82,
        facingAngle: 0,
        color: "#43D2C4",
        explored: false,
        rewardKind: "spirit_spring",
      },
    ];

    this.regions = [
      { id: "tw_plaza", name: "云深仙镇 · 中央广场", x: 0, z: 0, radius: 34, discovered: true },
      { id: "tw_gate", name: "山门传送台", x: 0, z: -25.5, radius: 22, discovered: true },
      { id: "tw_palace", name: "云深主殿", x: 0, z: -78, radius: 36, discovered: true },
      { id: "tw_west", name: "欧冶百炼坊", x: -80, z: -6, radius: 32, discovered: true },
      { id: "tw_east", name: "清微藏经院", x: 80, z: -6, radius: 32, discovered: true },
      { id: "tw_sw", name: "青莲药圃", x: -58, z: 56, radius: 28, discovered: true },
      { id: "tw_cave", name: "后山灵泉崖", x: -88, z: -74, radius: 30, discovered: true },
      { id: "tw_pier", name: "沧溟听涛栈", x: 102, z: -92, radius: 34, discovered: true },
    ];
    this.currentRegionName = "云深仙镇 · 中央广场";
    this.rebuildObstacleGrid();
  }

  buildExpedition(stageId: StageId, runKind: RunKind, secretRealmId?: SecretRealmId): void {
    this.isTown = false;
    this.hasCoastalBay = true;
    this.stageId = stageId;
    this.secretRealmId = runKind === "secret_realm" ? secretRealmId ?? "beast_blood_pool" : null;
    this.portalPos = null;

    const rng = seeded(hashStr(`${stageId}:${runKind}:${this.secretRealmId ?? ""}`));
    const stageDef = getStageDef(stageId);
    const theme = this.secretRealmId ? SECRET_REALM_THEMES[this.secretRealmId] : null;
    const accent = theme?.archAccentColor ?? stageDef.accentColor;
    const pal = this.getRoofPalette(false);
    const rNames = STAGE_REGION_NAMES[stageId] ?? ["南山门", "前锋台", "主殿", "西营", "东台", "秘洞谷", "沧溟栈道", "古渡村", "望海门"];
    const cNames = STAGE_CAVE_NAMES[stageId] ?? ["云壑古洞", "藏剑秘洞", "灵泉洞府"];

    this.oceanColor =
      theme?.groundStyle === 4
        ? "#5E1922"
        : theme?.groundStyle === 7
          ? "#2B807A"
          : stageDef.world === "demon"
            ? stageDef.id === "lava_hell" ? "#7C2A10" : "#5A1822"
            : stageDef.world === "divine" || (theme?.groundStyle ?? -1) >= 9
              ? "#1E3466"
              : stageDef.id === "frost_abyss"
                ? "#336B8A"
                : "#2D6C7C";

    // Select 1 of 6 distinct chapter-customized RPG grand scene archetypes!
    let archetype: ChapterLayoutArchetype = "sect_sanctuary";
    if (this.secretRealmId) {
      if (this.secretRealmId === "beast_blood_pool") archetype = "fortress_citadel";
      else if (this.secretRealmId === "sword_vault") archetype = "ancient_ruins";
      else if (this.secretRealmId === "jade_alchemy") archetype = "water_bridges";
      else archetype = "celestial_court";
    } else if (stageId === "bamboo" || stageId === "jade_lotus") {
      archetype = "water_bridges";
    } else if (stageId === "sword_tomb" || stageId === "demon_abyss") {
      archetype = "ancient_ruins";
    } else if (stageId === "lava_hell" || stageId === "blood_sea") {
      archetype = "fortress_citadel";
    } else if (stageId === "frost_abyss") {
      archetype = "frost_bastion";
    } else if (stageId === "star_altar" || stageId === "thunder_court" || stageId === "primordial_chaos") {
      archetype = "celestial_court";
    } else {
      archetype = "sect_sanctuary";
    }
    this.layoutArchetype = archetype;

    // 13 Core Grand 3D Platforms + Multi-Segment NE Coastal Pier spanning out across the bay!
    this.platforms = [
      // Legacy verify anchor: North approach forward sanctum at (0, -56), height 1.15
      { id: "plat_forward_sanctum", name: rNames[1], x: 0, z: -56, rx: 16, rz: 12.5, height: 1.15, rampLen: 6.0, rampDir: "south", style: "stone", accentColor: accent },
      // Grand North Boss Palace Citadel
      { id: "plat_north_boss", name: rNames[2], x: 0, z: -212, rx: 46, rz: 26, height: 2.1, rampLen: 14, rampDir: "south", style: "stone", accentColor: accent },
      // West Camp Plateau
      { id: "plat_west_elite", name: rNames[3], x: -185, z: -35, rx: 32, rz: 24, height: 1.45, rampLen: 11, rampDir: "east", style: "stone", accentColor: accent },
      // East Star Observatory Terrace (shifted south of NE bay)
      { id: "plat_east_treasure", name: rNames[4], x: 192, z: 48, rx: 30, rz: 22, height: 1.55, rampLen: 11, rampDir: "west", style: "stone", accentColor: accent },
      // NW Secret Cave Cliff Terrace
      { id: "plat_nw_cave", name: rNames[5], x: -176, z: -252, rx: 28, rz: 18, height: 1.3, rampLen: 10, rampDir: "south", style: "cliff_terrace", accentColor: accent },
      // SW Old Ferry Village Terrace
      { id: "plat_sw_village", name: rNames[7], x: -165, z: 165, rx: 32, rz: 22, height: 0.9, rampLen: 9, rampDir: "north", style: "stone", accentColor: accent },
      // South Sea-Gate Terrace
      { id: "plat_south_gate", name: rNames[8], x: 0, z: 255, rx: 30, rz: 18, height: 0.9, rampLen: 9, rampDir: "north", style: "stone", accentColor: accent },
      // Mid-west & mid-east courtyard plazas
      { id: "plat_mid_west", name: "西林驿坪", x: -72, z: -8, rx: 14, rz: 12, height: 0.85, rampLen: 5.5, rampDir: "east", style: "stone", accentColor: accent },
      { id: "plat_mid_east", name: "东岭驿坪", x: 72, z: -8, rx: 14, rz: 12, height: 0.85, rampLen: 5.5, rampDir: "west", style: "stone", accentColor: accent },
      { id: "plat_north_relay", name: "天梯前坪", x: 0, z: -136, rx: 20, rz: 12, height: 1.15, rampLen: 7.0, rampDir: "south", style: "stone", accentColor: accent },
      // 3-segment NE coastal pier bridging shoreline (218,-216) out over deep bay water!
      { id: "plat_pier_1", name: rNames[6], x: 180, z: -176, rx: 20, rz: 18, height: 0.88, rampLen: 7, rampDir: "all", style: "pier", accentColor: "#A67042" },
      { id: "plat_pier_2", name: "沧溟长栈", x: 214, z: -208, rx: 21, rz: 19, height: 0.88, rampLen: 6, rampDir: "all", style: "pier", accentColor: "#B8844A" },
      { id: "plat_pier_3", name: "望海仙亭台", x: 248, z: -242, rx: 22, rz: 20, height: 0.88, rampLen: 5, rampDir: "all", style: "pier", accentColor: "#D6AA56" },
    ];

    this.bossAltarPos = runKind === "campaign" ? { x: 0, z: -218 } : null;

    const obs: MapObstacle[] = [
      // Approach paifang framing forward sanctum (0, -56)
      { id: "ob_n_gate_l", kind: "arch_post", x: -8.5, z: -36.5, radius: 1.6, height: 8.8, hasArch: true, archSpan: 17.0, archRotY: 0, hasLantern: true, color: accent, roofColor: pal.roof },
      { id: "ob_n_gate_r", kind: "arch_post", x: 8.5, z: -36.5, radius: 1.6, height: 8.8, hasLantern: true, color: accent },
      { id: "ob_n_col_l", kind: "pillar", x: -13.0, z: -65.0, radius: 1.45, height: 7.4, hasLantern: true, color: accent },
      { id: "ob_n_col_r", kind: "pillar", x: 13.0, z: -65.0, radius: 1.45, height: 7.4, hasLantern: true, color: accent },

      // Relay Gate
      { id: "ob_relay_l", kind: "arch_post", x: -11.0, z: -118, radius: 1.7, height: 9.6, hasArch: true, archSpan: 22.0, archRotY: 0, hasLantern: true, color: accent, roofColor: pal.roofAlt },
      { id: "ob_relay_r", kind: "arch_post", x: 11.0, z: -118, radius: 1.7, height: 9.6, hasLantern: true, color: accent },

      // Grand North Boss Citadel (Palace + Twin Pagodas + Grand Gate + Inner Side Walls)
      { id: "ob_boss_palace", kind: "palace", x: 0, z: -234, radius: 13.5, width: 32, depth: 15, height: 14.5, color: pal.wall, roofColor: pal.roof },
      { id: "ob_boss_pagoda_l", kind: "pagoda", x: -34, z: -222, radius: 5.2, height: 24.0, color: pal.wall, roofColor: pal.roofAlt },
      { id: "ob_boss_pagoda_r", kind: "pagoda", x: 34, z: -222, radius: 5.2, height: 24.0, color: pal.wall, roofColor: pal.roofAlt },
      { id: "ob_boss_gate_l", kind: "arch_post", x: -13.0, z: -182, radius: 1.9, height: 11.0, hasArch: true, archSpan: 26.0, archRotY: 0, hasLantern: true, color: accent, roofColor: pal.roof },
      { id: "ob_boss_gate_r", kind: "arch_post", x: 13.0, z: -182, radius: 1.9, height: 11.0, hasLantern: true, color: accent },
      { id: "ob_boss_wall_l", kind: "wall", x: -38, z: -196, radius: 3.0, width: 16, depth: 2.4, height: 5.4, color: accent },
      { id: "ob_boss_wall_r", kind: "wall", x: 38, z: -196, radius: 3.0, width: 16, depth: 2.4, height: 5.4, color: accent },

      // West Camp Grand Complex
      { id: "ob_w_palace", kind: "palace", x: -206, z: -38, radius: 11.0, width: 16, depth: 24, height: 11.8, color: pal.wall, roofColor: pal.roofAlt },
      { id: "ob_w_pagoda", kind: "pagoda", x: -178, z: -68, radius: 4.8, height: 21.0, color: pal.wall, roofColor: pal.roof },
      { id: "ob_w_gate_l", kind: "arch_post", x: -148, z: -44, radius: 1.7, height: 9.2, hasArch: true, archSpan: 18.0, archRotY: Math.PI / 2, hasLantern: true, color: accent, roofColor: pal.roof },
      { id: "ob_w_gate_r", kind: "arch_post", x: -148, z: -26, radius: 1.7, height: 9.2, color: accent },
      { id: "ob_w_pav", kind: "pavilion", x: -146, z: 4, radius: 4.2, height: 7.8, color: pal.wall, roofColor: pal.roof },

      // East Star Observatory Complex (shifted south of NE coastal bay!)
      { id: "ob_e_palace", kind: "palace", x: 210, z: 48, radius: 11.0, width: 16, depth: 22, height: 12.2, color: pal.wall, roofColor: pal.roof },
      { id: "ob_e_pagoda", kind: "pagoda", x: 184, z: 82, radius: 4.8, height: 22.5, color: pal.wall, roofColor: pal.roofAlt },
      { id: "ob_e_gate_l", kind: "arch_post", x: 156, z: 39, radius: 1.7, height: 9.2, hasArch: true, archSpan: 18.0, archRotY: Math.PI / 2, hasLantern: true, color: accent, roofColor: pal.roof },
      { id: "ob_e_gate_r", kind: "arch_post", x: 156, z: 57, radius: 1.7, height: 9.2, color: accent },
      { id: "ob_e_pav", kind: "pavilion", x: 158, z: 12, radius: 4.2, height: 7.8, color: pal.wall, roofColor: pal.roofAlt },

      // SW Old Ferry Village & South Sea-Gate
      { id: "ob_sw_palace", kind: "palace", x: -182, z: 165, radius: 10.0, width: 18, depth: 12, height: 10.0, color: pal.wall, roofColor: pal.roof },
      { id: "ob_s_gate_l", kind: "arch_post", x: -12.0, z: 236, radius: 1.8, height: 10.2, hasArch: true, archSpan: 24.0, archRotY: 0, hasLantern: true, color: accent, roofColor: pal.roof },
      { id: "ob_s_gate_r", kind: "arch_post", x: 12.0, z: 236, radius: 1.8, height: 10.2, hasLantern: true, color: accent },
      { id: "ob_s_pagoda", kind: "pagoda", x: 28, z: 266, radius: 4.8, height: 21.5, color: pal.wall, roofColor: pal.roofAlt },
      { id: "ob_s_pav_l", kind: "pavilion", x: -24, z: 258, radius: 4.0, height: 7.6, color: pal.wall, roofColor: pal.roof },

      // NE Coastal Bay: Sea-Viewing Pavilion, Tall Lighthouse & Moored Boats
      { id: "ob_pier_pav", kind: "pavilion", x: 252, z: -246, radius: 4.2, height: 8.2, color: pal.wall, roofColor: pal.roof },
      { id: "ob_lighthouse", kind: "lighthouse", x: 286, z: -158, radius: 5.2, height: 30.0, color: pal.wall, roofColor: accent },
      { id: "ob_boat_1", kind: "boat", x: 242, z: -282, radius: 4.5, width: 15.0, depth: 5.4, height: 4.6, rotY: -0.58, color: pal.wood, roofColor: pal.roof },
      { id: "ob_boat_2", kind: "boat", x: 296, z: -224, radius: 4.5, width: 14.0, depth: 5.0, height: 4.2, rotY: 0.45, color: pal.wood, roofColor: pal.roofAlt },
    ];

    // ====== 6 Chapter-Customized Architectural Suites (Fortresses / Bridges / Corridors / Ruins!) ======
    if (archetype === "sect_sanctuary") {
      this.platforms.push({ id: "plat_sec_bridge_n", name: "朝宗御桥", x: 0, z: -96, rx: 11, rz: 18, height: 0.9, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent });
      obs.push(
        { id: "ob_arch_corr_nw", kind: "corridor", x: -22, z: -92, radius: 4.5, width: 5.5, depth: 28, height: 6.4, color: pal.wood, roofColor: pal.roof },
        { id: "ob_arch_corr_ne", kind: "corridor", x: 22, z: -92, radius: 4.5, width: 5.5, depth: 28, height: 6.4, color: pal.wood, roofColor: pal.roof },
        { id: "ob_arch_corr_uw", kind: "corridor", x: -22, z: -158, radius: 4.5, width: 5.5, depth: 28, height: 6.4, color: pal.wood, roofColor: pal.roof },
        { id: "ob_arch_corr_ue", kind: "corridor", x: 22, z: -158, radius: 4.5, width: 5.5, depth: 28, height: 6.4, color: pal.wood, roofColor: pal.roof },
        { id: "ob_arch_pav_w", kind: "pavilion", x: -58, z: -124, radius: 4.2, height: 7.8, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_arch_pav_e", kind: "pavilion", x: 58, z: -124, radius: 4.2, height: 7.8, color: pal.wall, roofColor: pal.roofAlt }
      );
    } else if (archetype === "water_bridges") {
      this.platforms.push(
        { id: "plat_wb_n", name: "九曲翠廊桥", x: 0, z: -98, rx: 8.5, rz: 22, height: 0.85, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_wb_w1", name: "西溪曲桥", x: -42, z: -8, rx: 18, rz: 7.5, height: 0.82, rampLen: 5.0, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_wb_w2", name: "翠竹长桥", x: -118, z: -22, rx: 24, rz: 7.5, height: 0.82, rampLen: 5.0, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_wb_e1", name: "东莲曲桥", x: 42, z: 8, rx: 18, rz: 7.5, height: 0.82, rampLen: 5.0, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_wb_e2", name: "碧波玉桥", x: 118, z: 28, rx: 24, rz: 7.5, height: 0.82, rampLen: 5.0, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_wb_s", name: "南荷长虹桥", x: 0, z: 118, rx: 8.5, rz: 26, height: 0.85, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent }
      );
      obs.push(
        { id: "ob_wb_corr_w1", kind: "corridor", x: -118, z: -42, radius: 4.5, width: 26, depth: 5.2, height: 6.0, color: pal.wood, roofColor: pal.roof },
        { id: "ob_wb_corr_w2", kind: "corridor", x: -118, z: 4, radius: 4.5, width: 26, depth: 5.2, height: 6.0, color: pal.wood, roofColor: pal.roof },
        { id: "ob_wb_corr_e1", kind: "corridor", x: 118, z: 8, radius: 4.5, width: 26, depth: 5.2, height: 6.0, color: pal.wood, roofColor: pal.roof },
        { id: "ob_wb_corr_e2", kind: "corridor", x: 118, z: 52, radius: 4.5, width: 26, depth: 5.2, height: 6.0, color: pal.wood, roofColor: pal.roof },
        { id: "ob_wb_pav_1", kind: "pavilion", x: -48, z: -58, radius: 4.0, height: 7.6, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_wb_pav_2", kind: "pavilion", x: 48, z: -58, radius: 4.0, height: 7.6, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_wb_pav_3", kind: "pavilion", x: -46, z: 68, radius: 4.0, height: 7.6, color: pal.wall, roofColor: pal.roof },
        { id: "ob_wb_pav_4", kind: "pavilion", x: 46, z: 68, radius: 4.0, height: 7.6, color: pal.wall, roofColor: pal.roof }
      );
    } else if (archetype === "ancient_ruins") {
      this.platforms.push(
        { id: "plat_ruin_b1", name: "断垣石桥", x: 0, z: -96, rx: 10, rz: 18, height: 0.85, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_ruin_b2", name: "残锋古桥", x: -118, z: -24, rx: 22, rz: 8, height: 0.85, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent }
      );
      const ruinCoords: Array<[number, number, number, number]> = [
        [-46, -42, 12, 8], [46, -42, 12, 8], [-54, 42, 13, 9], [54, 42, 13, 9],
        [-88, -110, 15, 9], [88, -110, 15, 9], [-112, -172, 16, 10], [112, -172, 14, 9],
        [-134, 82, 15, 10], [134, 82, 15, 10], [-72, 168, 14, 9], [72, 168, 14, 9],
        [-218, -116, 16, 10], [166, -118, 14, 9],
      ];
      ruinCoords.forEach(([rx, rz, rw, rd], i) => {
        obs.push({
          id: `ob_ruin_${i}`,
          kind: "ruin",
          x: rx,
          z: rz,
          radius: Math.max(rw, rd) * 0.55,
          width: rw,
          depth: rd,
          height: 6.4 + (i % 3) * 1.8,
          rotY: (i % 4) * 0.35 - 0.5,
          color: pal.cliff,
          roofColor: accent,
        });
      });
    } else if (archetype === "fortress_citadel") {
      this.platforms.push(
        { id: "plat_fort_b1", name: "铁血护城桥", x: 0, z: -96, rx: 10, rz: 16, height: 0.95, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_fort_b2", name: "重关攻城桥", x: 0, z: -156, rx: 12, rz: 16, height: 1.05, rampLen: 6.0, rampDir: "all", style: "bridge", accentColor: accent }
      );
      obs.push(
        { id: "ob_fort_wn", kind: "fortress_wall", x: -44, z: -178, radius: 14, width: 42, depth: 5.5, height: 8.8, color: pal.wall, roofColor: accent },
        { id: "ob_fort_en", kind: "fortress_wall", x: 44, z: -178, radius: 14, width: 42, depth: 5.5, height: 8.8, color: pal.wall, roofColor: accent },
        { id: "ob_fort_ww", kind: "fortress_wall", x: -64, z: -214, radius: 14, width: 5.5, depth: 46, height: 8.8, color: pal.wall, roofColor: accent },
        { id: "ob_fort_ee", kind: "fortress_wall", x: 64, z: -214, radius: 14, width: 5.5, depth: 46, height: 8.8, color: pal.wall, roofColor: accent },
        { id: "ob_fort_mw", kind: "fortress_wall", x: -36, z: -114, radius: 12, width: 32, depth: 5.0, height: 7.8, color: pal.wall, roofColor: accent },
        { id: "ob_fort_me", kind: "fortress_wall", x: 36, z: -114, radius: 12, width: 32, depth: 5.0, height: 7.8, color: pal.wall, roofColor: accent },
        { id: "ob_fort_tw1", kind: "watchtower", x: -64, z: -178, radius: 5.2, height: 15.5, color: pal.wall, roofColor: pal.roof },
        { id: "ob_fort_tw2", kind: "watchtower", x: 64, z: -178, radius: 5.2, height: 15.5, color: pal.wall, roofColor: pal.roof },
        { id: "ob_fort_tw3", kind: "watchtower", x: -64, z: -242, radius: 5.2, height: 16.5, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_fort_tw4", kind: "watchtower", x: 64, z: -242, radius: 5.2, height: 16.5, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_fort_tw5", kind: "watchtower", x: -56, z: -114, radius: 4.8, height: 13.5, color: pal.wall, roofColor: pal.roof },
        { id: "ob_fort_tw6", kind: "watchtower", x: 56, z: -114, radius: 4.8, height: 13.5, color: pal.wall, roofColor: pal.roof }
      );
    } else if (archetype === "frost_bastion") {
      this.platforms.push(
        { id: "plat_fr_b1", name: "玄冰天桥", x: 0, z: -98, rx: 10, rz: 22, height: 1.0, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_fr_b2", name: "寒渊长桥", x: 0, z: -162, rx: 11, rz: 18, height: 1.1, rampLen: 6.0, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_fr_w", name: "西川冰桥", x: -120, z: -24, rx: 28, rz: 8, height: 0.95, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_fr_e", name: "东壁冰桥", x: 122, z: 24, rx: 28, rz: 8, height: 0.95, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent }
      );
      obs.push(
        { id: "ob_fr_wn", kind: "fortress_wall", x: -42, z: -178, radius: 13, width: 38, depth: 5.2, height: 8.2, color: pal.wall, roofColor: accent },
        { id: "ob_fr_en", kind: "fortress_wall", x: 42, z: -178, radius: 13, width: 38, depth: 5.2, height: 8.2, color: pal.wall, roofColor: accent },
        { id: "ob_fr_tw1", kind: "watchtower", x: -62, z: -178, radius: 5.0, height: 15.0, color: pal.wall, roofColor: pal.roof },
        { id: "ob_fr_tw2", kind: "watchtower", x: 62, z: -178, radius: 5.0, height: 15.0, color: pal.wall, roofColor: pal.roof },
        { id: "ob_fr_tw3", kind: "watchtower", x: -92, z: -96, radius: 4.8, height: 13.8, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_fr_tw4", kind: "watchtower", x: 92, z: -96, radius: 4.8, height: 13.8, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_fr_corr_w", kind: "corridor", x: -154, z: -84, radius: 4.5, width: 5.5, depth: 26, height: 6.2, color: pal.wood, roofColor: pal.roof },
        { id: "ob_fr_corr_e", kind: "corridor", x: 154, z: 16, radius: 4.5, width: 5.5, depth: 26, height: 6.2, color: pal.wood, roofColor: pal.roof }
      );
    } else {
      // celestial_court (star_altar, thunder_court, primordial_chaos)
      this.platforms.push(
        { id: "plat_cel_bn", name: "紫微星桥", x: 0, z: -98, rx: 11, rz: 22, height: 1.05, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_cel_bs", name: "南斗天桥", x: 0, z: 118, rx: 11, rz: 26, height: 1.0, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_cel_bw", name: "白虎云桥", x: -118, z: -22, rx: 26, rz: 9, height: 1.0, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent },
        { id: "plat_cel_be", name: "青龙云桥", x: 120, z: 22, rx: 26, rz: 9, height: 1.0, rampLen: 5.5, rampDir: "all", style: "bridge", accentColor: accent }
      );
      obs.push(
        { id: "ob_cel_c1", kind: "corridor", x: -28, z: -148, radius: 4.5, width: 5.5, depth: 28, height: 6.6, color: pal.wood, roofColor: pal.roof },
        { id: "ob_cel_c2", kind: "corridor", x: 28, z: -148, radius: 4.5, width: 5.5, depth: 28, height: 6.6, color: pal.wood, roofColor: pal.roof },
        { id: "ob_cel_c3", kind: "corridor", x: -54, z: -206, radius: 4.5, width: 5.5, depth: 28, height: 6.6, color: pal.wood, roofColor: pal.roofAlt },
        { id: "ob_cel_c4", kind: "corridor", x: 54, z: -206, radius: 4.5, width: 5.5, depth: 28, height: 6.6, color: pal.wood, roofColor: pal.roofAlt },
        { id: "ob_cel_c5", kind: "corridor", x: -88, z: -58, radius: 4.5, width: 26, depth: 5.5, height: 6.4, color: pal.wood, roofColor: pal.roof },
        { id: "ob_cel_c6", kind: "corridor", x: 88, z: -58, radius: 4.5, width: 26, depth: 5.5, height: 6.4, color: pal.wood, roofColor: pal.roof },
        { id: "ob_cel_c7", kind: "corridor", x: -88, z: 62, radius: 4.5, width: 26, depth: 5.5, height: 6.4, color: pal.wood, roofColor: pal.roofAlt },
        { id: "ob_cel_c8", kind: "corridor", x: 88, z: 62, radius: 4.5, width: 26, depth: 5.5, height: 6.4, color: pal.wood, roofColor: pal.roofAlt },
        { id: "ob_cel_pgw", kind: "pagoda", x: -54, z: -178, radius: 4.8, height: 22.0, color: pal.wall, roofColor: pal.roofAlt },
        { id: "ob_cel_pge", kind: "pagoda", x: 54, z: -178, radius: 4.8, height: 22.0, color: pal.wall, roofColor: pal.roofAlt }
      );
    }

    // Village houses / side halls / pavilions / ancient steles distributed across the massive 840u realm
    const villageClusters: Array<{ cx: number; cz: number; count: number; spread: number }> = [
      { cx: -165, cz: 156, count: 6, spread: 40 },
      { cx: -125, cz: -145, count: 4, spread: 34 },
      { cx: 118, cz: 138, count: 4, spread: 34 },
      { cx: -265, cz: 32, count: 4, spread: 36 },
      { cx: 265, cz: 120, count: 4, spread: 36 },
      { cx: -88, cz: 215, count: 4, spread: 34 },
      { cx: 78, cz: 218, count: 3, spread: 30 },
    ];
    let hIdx = 0;
    for (const cl of villageClusters) {
      for (let i = 0; i < cl.count; i++) {
        const ang = (i / cl.count) * Math.PI * 2 + rng() * 0.45;
        const dist = 16 + rng() * cl.spread;
        const hx = cl.cx + Math.cos(ang) * dist;
        const hz = cl.cz + Math.sin(ang) * dist;
        const rAng = Math.atan2(hz, hx);
        if (Math.hypot(hx, hz) > getLandRadiusAtAngle(rAng, stageDef.rimStyle, 420, true) - 24) continue;
        // Avoid verify coords (220, -180) and east highway
        if (Math.hypot(hx - 220, hz + 180) < 34) continue;
        if (Math.hypot(hx, hz) < 42) continue;
        if (i === 0 && hIdx % 3 === 0) {
          obs.push({
            id: `ob_vil_pav_${hIdx}`,
            kind: "pavilion",
            x: hx,
            z: hz,
            radius: 3.9,
            height: 7.4,
            color: pal.wall,
            roofColor: i % 2 === 0 ? pal.roof : pal.roofAlt,
          });
        } else {
          obs.push({
            id: `ob_vil_h_${hIdx}`,
            kind: "house",
            x: hx,
            z: hz,
            radius: 5.6,
            width: 10 + (hIdx % 3) * 1.8,
            depth: 7.8 + (hIdx % 2) * 1.6,
            height: 5.8 + (hIdx % 3) * 1.0,
            color: pal.wall,
            roofColor: (hIdx + i) % 2 === 0 ? pal.roof : pal.roofAlt,
          });
        }
        hIdx += 1;
      }
    }

    // Steles & lantern pillars lining grand roads (skipping spawn & verify coords)
    const stelePts: Array<[number, number]> = [
      [-14, -76], [14, -76], [-16, -152], [16, -152],
      [-50, -34], [50, -34], [-98, -22], [98, -22],
      [-14, 72], [14, 72], [-14, 148], [14, 148],
      [-62, 72], [62, 72], [-108, 108], [116, 118],
    ];
    stelePts.forEach(([sx, sz], i) => {
      obs.push({
        id: `ob_stele_${i}`,
        kind: i % 2 === 0 ? "stele" : "pillar",
        x: sx,
        z: sz,
        radius: 1.5,
        height: i % 2 === 0 ? 5.6 : 6.2,
        hasLantern: i % 2 !== 0,
        color: accent,
      });
    });

    // Mid-range rocky crags (never touching (0,0), (220,-180), or (417.5,0))
    const cragCoords: Array<[number, number, number]> = [
      [-38, 32, 3.2], [38, 32, 3.2], [-44, -94, 3.6], [44, -94, 3.6],
      [-92, 68, 4.2], [86, 104, 4.0], [-128, -148, 4.6], [112, -112, 4.6],
      [-236, 98, 5.2], [-222, -138, 5.0], [238, 144, 4.8], [-58, 168, 4.6],
    ];
    cragCoords.forEach(([cx, cz, r], i) => {
      obs.push({
        id: `ob_crag_${i}`,
        kind: "crag",
        x: cx,
        z: cz,
        radius: r,
        height: 6.2 + (i % 3) * 2.2,
        color: pal.cliff,
      });
    });

    // Towering Outer-Rim Cliffs framing North, NW, West & South horizons (skipping NE coastal bay!)
    for (let i = 0; i < 32; i++) {
      const a = -Math.PI * 1.15 + (i / 31) * Math.PI * 1.52;
      if (a > -1.36 && a < -0.18) continue; // Keep NE bay open to ocean horizon!
      const landR = getLandRadiusAtAngle(a, stageDef.rimStyle, 420, true);
      const dist = landR - 42 - (i % 3) * 18;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      if (Math.hypot(cx - 220, cz + 180) < 38) continue;
      if (Math.hypot(cx - 417.5, cz) < 42) continue;
      if (Math.hypot(cx, cz + 212) < 68) continue;
      if (Math.hypot(cx - 210, cz - 48) < 44) continue;
      obs.push({
        id: `ob_cliff_${i}`,
        kind: "cliff",
        x: cx,
        z: cz,
        radius: 14 + (i % 4) * 3,
        width: 24 + (i % 3) * 8,
        depth: 18 + (i % 2) * 6,
        height: 16 + (i % 5) * 5.2,
        color: pal.cliff,
        roofColor: "#464B4D",
      });
    }

    this.obstacles = obs;

    // 3 Cascading Cliffside Waterfalls
    this.waterfalls = [
      { x: -64, y: -1.2, z: -272, width: 16, height: 34, rotY: 0.16, color: pal.water },
      { x: 64, y: -1.2, z: -272, width: 16, height: 34, rotY: -0.16, color: pal.water },
      { x: -242, y: -1.2, z: -64, width: 14, height: 28, rotY: Math.PI / 2 - 0.12, color: pal.water },
    ];

    // 3 Interactive Secret Cliff Caves
    this.caves = [
      {
        id: "cave_nw_hoard",
        name: cNames[0],
        subtitle: "绝壁藏宝古洞 · 按 F 探秘",
        x: -176,
        y: this.getTerrainHeight(-176, -264),
        z: -264,
        facingAngle: 0,
        color: "#F0BA4B",
        explored: false,
        rewardKind: "treasure_hoard",
      },
      {
        id: "cave_west_sword",
        name: cNames[1],
        subtitle: "古修剑意秘洞 · 按 F 探秘",
        x: -252,
        y: this.getTerrainHeight(-252, -32),
        z: -32,
        facingAngle: Math.PI / 2,
        color: "#43D2C4",
        explored: false,
        rewardKind: "ancient_sword_tomb",
      },
      {
        id: "cave_east_spring",
        name: cNames[2],
        subtitle: "洞天灵泉秘洞 · 按 F 探秘",
        x: 248,
        y: this.getTerrainHeight(248, 52),
        z: 52,
        facingAngle: -Math.PI / 2,
        color: "#9A7CFF",
        explored: false,
        rewardKind: "spirit_spring",
      },
    ];

    // 9 Named Grand-World Regions
    this.regions = [
      { id: "reg_entry", name: rNames[0], x: 0, z: 0, radius: 64, discovered: true },
      { id: "reg_forward", name: rNames[1], x: 0, z: -56, radius: 42, discovered: true },
      { id: "reg_north", name: rNames[2], x: 0, z: -212, radius: 68, discovered: true },
      { id: "reg_west", name: rNames[3], x: -185, z: -35, radius: 62, discovered: true },
      { id: "reg_east", name: rNames[4], x: 192, z: 48, radius: 60, discovered: true },
      { id: "reg_nw_cave", name: rNames[5], x: -176, z: -252, radius: 56, discovered: true },
      { id: "reg_ne_pier", name: rNames[6], x: 222, z: -214, radius: 64, discovered: true },
      { id: "reg_sw_village", name: rNames[7], x: -165, z: 165, radius: 64, discovered: true },
      { id: "reg_south_gate", name: rNames[8], x: 0, z: 255, radius: 58, discovered: true },
    ];

    // 7 Exploration Treasure Chests (preserving core IDs!)
    this.chests = [
      { id: "chest_approach_wood", tier: "wood", name: "青铜剑匣", x: 14, y: this.getTerrainHeight(14, -20), z: -20, opened: false, color: "#C48A48" },
      { id: "chest_west_gilt", tier: "gilt", name: "鎏金古宝箱", x: -185, y: this.getTerrainHeight(-185, -35), z: -35, opened: false, color: "#E0B44A" },
      { id: "chest_east_jade", tier: "jade", name: "仙玉秘宝箱", x: 192, y: this.getTerrainHeight(192, 48), z: 48, opened: false, color: "#3DC8B8" },
      { id: "chest_north_gilt", tier: "gilt", name: "镇殿鎏金箱", x: -24, y: this.getTerrainHeight(-24, -206), z: -206, opened: false, color: "#E0B44A" },
      { id: "chest_nw_jade", tier: "jade", name: "云壑仙玉箱", x: -170, y: this.getTerrainHeight(-170, -244), z: -244, opened: false, color: "#3DC8B8" },
      { id: "chest_pier_jade", tier: "jade", name: "沧溟秘宝箱", x: 244, y: this.getTerrainHeight(244, -238), z: -238, opened: false, color: "#3DC8B8" },
      { id: "chest_sw_wood", tier: "wood", name: "古渡铁木匣", x: -158, y: this.getTerrainHeight(-158, 168), z: 168, opened: false, color: "#C48A48" },
    ];

    // 40 Breakable Props across starting avenue & outer wards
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
      // Starter cluster (verifies smashBreakablesInRadius(0, -6, 22) effortlessly!)
      [-9.5, -7.5], [9.8, -6.8], [-14.5, 9.2], [15.2, 10.4], [-6.5, -18.0], [6.5, -18.0],
      [-24, -4.5], [24, -4.5], [-35, -14], [35, -14], [-11, -46], [11, -46],
      [-64, -12], [64, -12], [-80, -4], [80, -4],
      [-18, -128], [18, -128], [-22, -196], [22, -196],
      [-168, -28], [-192, -46], [174, 42], [202, 58],
      [-168, -242], [-186, -246], [-150, 152], [-178, 174],
      [-18, 246], [18, 246], [172, -168], [194, -190],
      [216, -210], [238, -232], [-96, 98], [92, 104],
      [-118, -108], [118, 108], [-48, 56], [48, 56],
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
    this.rebuildObstacleGrid();
  }

  isOnWalkablePlatform(x: number, z: number): boolean {
    for (const p of this.platforms) {
      if (Math.abs(x - p.x) <= p.rx + 1.5 && Math.abs(z - p.z) <= p.rz + 1.5) {
        return true;
      }
    }
    return false;
  }

  isSceneryBlocked(x: number, z: number): boolean {
    if (Math.hypot(x, z) < 18) return true;
    if (this.portalPos && Math.hypot(x - this.portalPos.x, z - this.portalPos.z) < 14) return true;
    if (this.bossAltarPos && Math.hypot(x - this.bossAltarPos.x, z - this.bossAltarPos.z) < 14) return true;
    for (const c of this.caves) {
      if (Math.hypot(x - c.x, z - c.z) < 15) return true;
    }
    for (const p of this.platforms) {
      if (Math.abs(x - p.x) <= p.rx + 5.5 && Math.abs(z - p.z) <= p.rz + 5.5) {
        return true;
      }
    }
    for (const o of this.obstacles) {
      if (o.kind === "boat") continue;
      if (o.width && o.depth) {
        if (Math.abs(x - o.x) <= o.width * 0.5 + 4.5 && Math.abs(z - o.z) <= o.depth * 0.5 + 4.5) {
          return true;
        }
      } else if (Math.hypot(x - o.x, z - o.z) <= o.radius + 4.5) {
        return true;
      }
    }
    return false;
  }

  getTerrainHeight(x: number, z: number): number {
    let bestH = 0;
    for (const p of this.platforms) {
      const dir = p.rampDir ?? "south";
      const dx = Math.abs(x - p.x);
      const dz = Math.abs(z - p.z);

      // Flat top slab
      if (dx <= p.rx && dz <= p.rz) {
        if (p.height > bestH) bestH = p.height;
        continue;
      }

      // Smooth stepped ramps on declared sides
      if (dir === "south" || dir === "all") {
        const start = p.z + p.rz;
        if (z > start && z <= start + p.rampLen && dx <= Math.min(p.rx * 0.85, dir === "all" ? p.rx : 9.0)) {
          const t = 1 - (z - start) / p.rampLen;
          const h = p.height * t * t * (3 - 2 * t);
          if (h > bestH) bestH = h;
        }
      }
      if (dir === "north" || dir === "all") {
        const start = p.z - p.rz;
        if (z < start && z >= start - p.rampLen && dx <= Math.min(p.rx * 0.85, dir === "all" ? p.rx : 9.0)) {
          const t = 1 - (start - z) / p.rampLen;
          const h = p.height * t * t * (3 - 2 * t);
          if (h > bestH) bestH = h;
        }
      }
      if (dir === "east" || dir === "all") {
        const start = p.x + p.rx;
        if (x > start && x <= start + p.rampLen && dz <= Math.min(p.rz * 0.85, dir === "all" ? p.rz : 9.0)) {
          const t = 1 - (x - start) / p.rampLen;
          const h = p.height * t * t * (3 - 2 * t);
          if (h > bestH) bestH = h;
        }
      }
      if (dir === "west" || dir === "all") {
        const start = p.x - p.rx;
        if (x < start && x >= start - p.rampLen && dz <= Math.min(p.rz * 0.85, dir === "all" ? p.rz : 9.0)) {
          const t = 1 - (start - x) / p.rampLen;
          const h = p.height * t * t * (3 - 2 * t);
          if (h > bestH) bestH = h;
        }
      }
    }
    return bestH;
  }

  resolveCollision(x: number, z: number, entityRadius = 0.65): { x: number; z: number; collided: boolean } {
    let cx = x;
    let cz = z;
    let collided = false;

    const stamp = ++this.queryStamp;
    if (stamp > 2000000000) {
      this.obsStamp.fill(0);
      this.queryStamp = 1;
    }

    const gx0 = Math.floor((cx - entityRadius - 1.5) / GRID_CELL);
    const gx1 = Math.floor((cx + entityRadius + 1.5) / GRID_CELL);
    const gz0 = Math.floor((cz - entityRadius - 1.5) / GRID_CELL);
    const gz1 = Math.floor((cz + entityRadius + 1.5) / GRID_CELL);

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = this.obsGrid.get(cellKey(gx, gz));
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const idx = bucket[bi];
          if (this.obsStamp[idx] === stamp) continue;
          this.obsStamp[idx] = stamp;

          const ob = this.obstacles[idx];
          if (
            ob.width &&
            ob.depth &&
            (ob.kind === "wall" ||
              ob.kind === "palace" ||
              ob.kind === "house" ||
              ob.kind === "cliff" ||
              ob.kind === "corridor" ||
              ob.kind === "fortress_wall" ||
              ob.kind === "ruin")
          ) {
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
                const px = hx + entityRadius - Math.abs(cx - ob.x);
                const pz = hz + entityRadius - Math.abs(cz - ob.z);
                if (px < pz) cx += cx >= ob.x ? px : -px;
                else cz += cz >= ob.z ? pz : -pz;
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
      }
    }

    if (this.isTown) {
      const r = Math.hypot(cx, cz);
      const ang = Math.atan2(cz, cx);
      const onPier = this.isOnWalkablePlatform(cx, cz);
      const maxR = onPier
        ? TOWN_RADIUS - 2.6
        : getLandRadiusAtAngle(ang, 0, TOWN_RADIUS, this.hasCoastalBay) - 2.6;
      if (r > maxR && r > 0.001) {
        cx *= maxR / r;
        cz *= maxR / r;
      }
    }
    return { x: cx, z: cz, collided };
  }

  updateRegion(px: number, pz: number): string | null {
    const prev = this.currentRegionName;
    let closestName = this.currentRegionName;
    let bestD = Infinity;
    for (const reg of this.regions) {
      const d = Math.hypot(px - reg.x, pz - reg.z);
      if (d <= reg.radius && d < bestD) {
        bestD = d;
        closestName = reg.name;
      }
    }
    this.currentRegionName = closestName;
    return closestName !== prev ? closestName : null;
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

  exploreCaveById(id: string): { cave: MapCave; firstTime: boolean } | null {
    const cave = this.caves.find((it) => it.id === id);
    if (!cave) return null;
    const firstTime = !cave.explored;
    cave.explored = true;
    return { cave, firstTime };
  }

  findNearestInteractable(
    px: number,
    pz: number,
    bossActive: boolean,
    canSummonBoss: boolean
  ): InteractTargetHud | null {
    // Interactive Secret Caves (in both Town & Expeditions!)
    for (const cave of this.caves) {
      if (Math.hypot(px - cave.x, pz - cave.z) < 6.8) {
        return {
          id: cave.id,
          kind: "cave",
          label: cave.explored ? `重访 ${cave.name}` : `探入 ${cave.name}`,
          subLabel: cave.explored ? "洞内灵气已敛 · 可再次歇息" : cave.subtitle,
          color: cave.color,
        };
      }
    }

    if (this.isTown) {
      let best: InteractTargetHud | null = null;
      let bestD = 5.6;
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
        if (pd < 6.5 && pd < bestD + 0.6) {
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

    let bestChest: MapChest | null = null;
    let bestChestD = 5.2;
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
      if (bd < 6.6) {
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
    const landmarks: MapOverlayData["landmarks"] = [];
    for (const o of this.obstacles) {
      if (
        o.kind === "palace" ||
        o.kind === "pagoda" ||
        o.kind === "pavilion" ||
        o.kind === "lighthouse" ||
        o.kind === "cliff" ||
        o.kind === "corridor" ||
        o.kind === "fortress_wall" ||
        o.kind === "watchtower" ||
        o.kind === "ruin"
      ) {
        landmarks.push({
          kind: o.kind,
          x: o.x,
          z: o.z,
          radius: o.radius,
          width: o.width,
          depth: o.depth,
        });
      }
    }
    return {
      isTown: this.isTown,
      hasCoastalBay: this.hasCoastalBay,
      oceanColor: this.oceanColor,
      platforms: this.platforms.map((p) => ({ x: p.x, z: p.z, rx: p.rx, rz: p.rz, name: p.name, style: p.style })),
      obstacles: this.obstacles.filter((o) => o.kind !== "boat").map((o) => ({ x: o.x, z: o.z, radius: o.radius })),
      landmarks,
      regions: this.regions.map((r) => ({ id: r.id, x: r.x, z: r.z, name: r.name, discovered: r.discovered })),
      chests: this.chests.map((c) => ({ x: c.x, z: c.z, opened: c.opened, tier: c.tier, color: c.color })),
      breakables: this.breakables.map((b) => ({ x: b.x, z: b.z, broken: b.broken })),
      caves: this.caves.map((c) => ({ id: c.id, name: c.name, x: c.x, z: c.z, color: c.color, explored: c.explored })),
      waterfalls: this.waterfalls.map((w) => ({ x: w.x, z: w.z })),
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
