import * as THREE from "three";
import { ARENA_RADIUS } from "../data/realmsData";
import { getLandRadiusAtAngle } from "../data/stagesData";
import { STAGE_SECONDARY_SCENERY, TOWN_NPCS, TOWN_PORTAL_POS, TOWN_RADIUS } from "../data/worldContentData";
import type { SceneryKey, SecretThemeOverride, StageDefinition } from "../types";
import type { WorldMapSystem } from "../world/WorldMapSystem";
import {
  ARCH_ACCENT_FRAG,
  ARCH_ACCENT_VERT,
  ARCH_ROOF_FRAG,
  ARCH_ROOF_VERT,
  ARCH_STONE_FRAG,
  ARCH_STONE_VERT,
  CAVE_PORTAL_FRAG,
  CAVE_PORTAL_VERT,
  TAIJI_VERT,
  TOWN_PORTAL_FRAG,
  WATERFALL_FRAG,
  WATERFALL_VERT,
} from "./shaders/inkShaders";

const MAX_SECONDARY_SCENERY = 96;
const MAX_ARCH_STONE = 2400;
const MAX_ARCH_ACCENT = 1200;
const MAX_ARCH_ROOF = 560;
const MAX_WATERFALLS = 12;
const MAX_CAVES = 8;
const MAX_CHESTS = 12;
const MAX_BREAKABLES = 56;

/**
 * Bespoke Song-Yuan curved-eaves pagoda / hip roof geometry (1 InstancedMesh draw call!).
 * Four concave sloping tiers flare outward at the corners with classic upturned eaves tips.
 */
function createCurvedRoofGeometry(): THREE.BufferGeometry {
  const rings = 5;
  const sides = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const t = i / rings; // 0 = eaves bottom, 1 = ridge peak
    const baseR = 0.56 * Math.pow(1 - t, 1.38) + 0.04 * t;
    const baseY = t * 0.96;
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * Math.PI * 2 + Math.PI / 4;
      const eaveBoost = Math.pow(1 - t, 2.2);
      const r = baseR * (1 + 0.16 * eaveBoost);
      const y = baseY + 0.14 * eaveBoost;
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
      uvs.push(j / sides, t);
    }
  }

  for (let i = 0; i < rings; i++) {
    const rowA = i * sides;
    const rowB = (i + 1) * sides;
    for (let j = 0; j < sides; j++) {
      const jn = (j + 1) % sides;
      const a = rowA + j;
      const b = rowA + jn;
      const c = rowB + jn;
      const d = rowB + j;
      // Outward CCW winding
      indices.push(a, d, b, d, c, b);
    }
  }

  // Cap top peak cleanly
  const apexIdx = positions.length / 3;
  positions.push(0, 1.0, 0);
  uvs.push(0.5, 1.0);
  const topRow = rings * sides;
  for (let j = 0; j < sides; j++) {
    const jn = (j + 1) % sides;
    indices.push(topRow + j, apexIdx, topRow + jn);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class WorldPropsRenderer {
  private readonly sceneryTextures: Record<SceneryKey, THREE.Texture>;
  private readonly secondaryMat: THREE.MeshBasicMaterial;
  private readonly secondaryInst: THREE.InstancedMesh;

  private readonly archStoneMat: THREE.ShaderMaterial;
  private readonly archStoneInst: THREE.InstancedMesh;
  private readonly archStoneColors: Float32Array;
  private readonly archStoneColorAttr: THREE.InstancedBufferAttribute;
  private readonly archStoneMatTypes: Float32Array;
  private readonly archStoneMatTypeAttr: THREE.InstancedBufferAttribute;

  private readonly archAccentMat: THREE.ShaderMaterial;
  private readonly archAccentInst: THREE.InstancedMesh;
  private readonly archAccentColors: Float32Array;
  private readonly archAccentColorAttr: THREE.InstancedBufferAttribute;

  private readonly archRoofMat: THREE.ShaderMaterial;
  private readonly archRoofInst: THREE.InstancedMesh;
  private readonly archRoofColors: Float32Array;
  private readonly archRoofColorAttr: THREE.InstancedBufferAttribute;

  private readonly waterfallMat: THREE.ShaderMaterial;
  private readonly waterfallInst: THREE.InstancedMesh;

  private readonly cavePortalMat: THREE.ShaderMaterial;
  private readonly cavePortalInst: THREE.InstancedMesh;
  private readonly caveColors: Float32Array;
  private readonly caveColorAttr: THREE.InstancedBufferAttribute;
  private readonly caveExplored: Float32Array;
  private readonly caveExploredAttr: THREE.InstancedBufferAttribute;

  private readonly chestMat: THREE.MeshLambertMaterial;
  private readonly chestInst: THREE.InstancedMesh;
  private readonly chestColors = new THREE.Color();

  private readonly breakableMat: THREE.MeshLambertMaterial;
  private readonly breakableInst: THREE.InstancedMesh;

  private readonly townGroup: THREE.Group;
  private readonly portalMat: THREE.ShaderMaterial;
  private readonly portalDisc: THREE.Mesh;
  private readonly npcMeshes: Array<{ id: string; group: THREE.Group; sprite: THREE.Mesh; ring: THREE.Mesh; baseY: number }> = [];

  private readonly dummy = new THREE.Object3D();
  private readonly tmpCol = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    sceneryTextures: Record<SceneryKey, THREE.Texture>,
    npcTextures: THREE.Texture[]
  ) {
    this.sceneryTextures = sceneryTextures;

    // 1. Secondary scenery billboard layer (adds multi-species flora/landmarks across the grand world)
    const secGeo = new THREE.PlaneGeometry(1, 1);
    secGeo.translate(0, 0.44, 0);
    this.secondaryMat = new THREE.MeshBasicMaterial({
      map: sceneryTextures.jade_palace ?? sceneryTextures.pine,
      color: new THREE.Color("#FFFFFF"),
      transparent: true,
      depthWrite: false,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    this.secondaryInst = new THREE.InstancedMesh(secGeo, this.secondaryMat, MAX_SECONDARY_SCENERY);
    this.secondaryInst.frustumCulled = false;
    this.secondaryInst.renderOrder = 12;
    scene.add(this.secondaryInst);

    // 2. 3D Multi-Material Architecture (0=carved stone/plaster, 1=axe-cut cliff rock, 2=timber floorboards)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.archStoneColors = new Float32Array(MAX_ARCH_STONE * 3);
    this.archStoneColorAttr = new THREE.InstancedBufferAttribute(this.archStoneColors, 3);
    this.archStoneMatTypes = new Float32Array(MAX_ARCH_STONE);
    this.archStoneMatTypeAttr = new THREE.InstancedBufferAttribute(this.archStoneMatTypes, 1);
    boxGeo.setAttribute("aColorTint", this.archStoneColorAttr);
    boxGeo.setAttribute("aMatType", this.archStoneMatTypeAttr);
    this.archStoneMat = new THREE.ShaderMaterial({
      uniforms: {
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uDarkMix: { value: 0 },
      },
      vertexShader: ARCH_STONE_VERT,
      fragmentShader: ARCH_STONE_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.archStoneInst = new THREE.InstancedMesh(boxGeo, this.archStoneMat, MAX_ARCH_STONE);
    this.archStoneInst.frustumCulled = false;
    this.archStoneInst.renderOrder = 6;
    scene.add(this.archStoneInst);

    // 3. 3D Gilt Accents (ridge beams, lanterns, glowing windows, lighthouse flame, boss bell, rune cores)
    const accentGeo = new THREE.BoxGeometry(1, 1, 1);
    this.archAccentColors = new Float32Array(MAX_ARCH_ACCENT * 3);
    this.archAccentColorAttr = new THREE.InstancedBufferAttribute(this.archAccentColors, 3);
    accentGeo.setAttribute("aColorTint", this.archAccentColorAttr);
    this.archAccentMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
      },
      vertexShader: ARCH_ACCENT_VERT,
      fragmentShader: ARCH_ACCENT_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.archAccentInst = new THREE.InstancedMesh(accentGeo, this.archAccentMat, MAX_ARCH_ACCENT);
    this.archAccentInst.frustumCulled = false;
    this.archAccentInst.renderOrder = 7;
    scene.add(this.archAccentInst);

    // 3b. 3D Curved-Eaves Song-Yuan Glazed Tiled Roofs & Mountain Peak Spires (1 InstancedMesh draw call!)
    const roofGeo = createCurvedRoofGeometry();
    this.archRoofColors = new Float32Array(MAX_ARCH_ROOF * 3);
    this.archRoofColorAttr = new THREE.InstancedBufferAttribute(this.archRoofColors, 3);
    roofGeo.setAttribute("aColorTint", this.archRoofColorAttr);
    this.archRoofMat = new THREE.ShaderMaterial({
      uniforms: {
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uDarkMix: { value: 0 },
      },
      vertexShader: ARCH_ROOF_VERT,
      fragmentShader: ARCH_ROOF_FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    this.archRoofInst = new THREE.InstancedMesh(roofGeo, this.archRoofMat, MAX_ARCH_ROOF);
    this.archRoofInst.frustumCulled = false;
    this.archRoofInst.renderOrder = 8;
    scene.add(this.archRoofInst);

    // 3c. Animated Cliffside Waterfalls (1 InstancedMesh draw call!)
    const wfGeo = new THREE.PlaneGeometry(1, 1);
    wfGeo.translate(0, 0.5, 0);
    this.waterfallMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterColor: { value: new THREE.Color("#B8DCD8") },
      },
      vertexShader: WATERFALL_VERT,
      fragmentShader: WATERFALL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.waterfallInst = new THREE.InstancedMesh(wfGeo, this.waterfallMat, MAX_WATERFALLS);
    this.waterfallInst.frustumCulled = false;
    this.waterfallInst.renderOrder = 10;
    this.waterfallInst.visible = false;
    scene.add(this.waterfallInst);

    // 3d. Glowing Arched Secret Cave Portals (1 InstancedMesh draw call!)
    const caveGeo = new THREE.PlaneGeometry(1, 1);
    caveGeo.translate(0, 0.5, 0);
    this.caveColors = new Float32Array(MAX_CAVES * 3);
    this.caveColorAttr = new THREE.InstancedBufferAttribute(this.caveColors, 3);
    this.caveExplored = new Float32Array(MAX_CAVES);
    this.caveExploredAttr = new THREE.InstancedBufferAttribute(this.caveExplored, 1);
    caveGeo.setAttribute("aColorTint", this.caveColorAttr);
    caveGeo.setAttribute("aExplored", this.caveExploredAttr);
    this.cavePortalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: CAVE_PORTAL_VERT,
      fragmentShader: CAVE_PORTAL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cavePortalInst = new THREE.InstancedMesh(caveGeo, this.cavePortalMat, MAX_CAVES);
    this.cavePortalInst.frustumCulled = false;
    this.cavePortalInst.renderOrder = 11;
    this.cavePortalInst.visible = false;
    scene.add(this.cavePortalInst);

    // 4. Interactive 3D Treasure Chests
    const chestGeo = new THREE.BoxGeometry(1.5, 1.0, 1.1);
    chestGeo.translate(0, 0.5, 0);
    this.chestMat = new THREE.MeshLambertMaterial({ color: "#FFFFFF" });
    this.chestInst = new THREE.InstancedMesh(chestGeo, this.chestMat, MAX_CHESTS);
    this.chestInst.frustumCulled = false;
    this.chestInst.renderOrder = 15;
    this.chestInst.visible = false;
    scene.add(this.chestInst);

    // 5. Interactive Breakable Props (alchemy urns / sword casks / crystals / spirit ore)
    const brkGeo = new THREE.CylinderGeometry(0.46, 0.62, 1.25, 8);
    brkGeo.translate(0, 0.62, 0);
    this.breakableMat = new THREE.MeshLambertMaterial({ color: "#FFFFFF" });
    this.breakableInst = new THREE.InstancedMesh(brkGeo, this.breakableMat, MAX_BREAKABLES);
    this.breakableInst.frustumCulled = false;
    this.breakableInst.renderOrder = 14;
    this.breakableInst.visible = false;
    scene.add(this.breakableInst);

    // 6. Town-only group: 5 Interactive Song-Yuan NPCs + Swirling Mountain Gate Portal
    this.townGroup = new THREE.Group();
    scene.add(this.townGroup);

    const portalGeo = new THREE.PlaneGeometry(11.4, 11.4);
    portalGeo.rotateX(-Math.PI / 2);
    this.portalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: TAIJI_VERT,
      fragmentShader: TOWN_PORTAL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.portalDisc = new THREE.Mesh(portalGeo, this.portalMat);
    this.portalDisc.position.set(TOWN_PORTAL_POS.x, 1.01, TOWN_PORTAL_POS.z);
    this.portalDisc.renderOrder = 11;
    this.townGroup.add(this.portalDisc);

    const npcQuad = new THREE.PlaneGeometry(3.25, 3.25);
    npcQuad.translate(0, 1.56, 0);
    const ringGeo = new THREE.RingGeometry(1.15, 1.48, 28);
    ringGeo.rotateX(-Math.PI / 2);

    for (const npc of TOWN_NPCS) {
      const grp = new THREE.Group();
      const tex = npcTextures[Math.min(npcTextures.length - 1, npc.spriteTier)] ?? npcTextures[0];
      const sp = new THREE.Mesh(
        npcQuad,
        new THREE.MeshBasicMaterial({
          map: tex,
          color: new THREE.Color(npc.robeTint),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      sp.renderOrder = 18;
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(npc.color),
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      ring.position.y = 0.06;
      grp.add(ring);
      grp.add(sp);
      const baseY = npc.id === "envoy_tianshu" ? 0.96 : 0;
      grp.position.set(npc.x, baseY, npc.z);
      this.townGroup.add(grp);
      this.npcMeshes.push({ id: npc.id, group: grp, sprite: sp, ring, baseY });
    }
  }

  private pushStone(
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string,
    matType = 0
  ): number {
    if (idx >= MAX_ARCH_STONE) return idx;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archStoneInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archStoneColors[idx * 3] = this.tmpCol.r;
    this.archStoneColors[idx * 3 + 1] = this.tmpCol.g;
    this.archStoneColors[idx * 3 + 2] = this.tmpCol.b;
    this.archStoneMatTypes[idx] = matType;
    return idx + 1;
  }

  private pushAccent(
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string
  ): number {
    if (idx >= MAX_ARCH_ACCENT) return idx;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archAccentInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archAccentColors[idx * 3] = this.tmpCol.r;
    this.archAccentColors[idx * 3 + 1] = this.tmpCol.g;
    this.archAccentColors[idx * 3 + 2] = this.tmpCol.b;
    return idx + 1;
  }

  private pushRoof(
    idx: number,
    x: number,
    baseY: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string
  ): number {
    if (idx >= MAX_ARCH_ROOF) return idx;
    this.dummy.position.set(x, baseY, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archRoofInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archRoofColors[idx * 3] = this.tmpCol.r;
    this.archRoofColors[idx * 3 + 1] = this.tmpCol.g;
    this.archRoofColors[idx * 3 + 2] = this.tmpCol.b;
    return idx + 1;
  }

  syncWorld(worldMap: WorldMapSystem, stage: StageDefinition, secretTheme: SecretThemeOverride | null): void {
    this.townGroup.visible = worldMap.isTown;
    const isDark = !worldMap.isTown && (secretTheme ? secretTheme.baseDarkness > 0.45 : stage.baseDarkness > 0.45);
    const fogHex = worldMap.isTown ? "#DED7C6" : secretTheme?.tintFog ?? stage.tintFog;
    this.archStoneMat.uniforms.uFogColor.value.set(fogHex);
    this.archStoneMat.uniforms.uDarkMix.value = isDark ? 1 : 0;
    this.archRoofMat.uniforms.uFogColor.value.set(fogHex);
    this.archRoofMat.uniforms.uDarkMix.value = isDark ? 1 : 0;

    const stoneBase = worldMap.isTown
      ? "#CFC7B4"
      : stage.world === "demon" && !secretTheme
        ? "#4C403D"
        : secretTheme?.baseDarkness && secretTheme.baseDarkness > 0.5
          ? "#434A63"
          : stage.world === "divine"
            ? "#4A5673"
            : "#CFC7B5";
    const stoneDark = worldMap.isTown
      ? "#9C927E"
      : isDark
        ? "#2D3040"
        : "#9B917E";
    const defaultRoof = worldMap.isTown
      ? "#2C6B6C"
      : stage.world === "demon" && !secretTheme
        ? "#5E2620"
        : stage.world === "divine"
          ? "#2B3F72"
          : "#346462";
    const pierWood = "#9B6D43";
    const pierDark = "#694526";
    const vermilion = stage.world === "divine" && !worldMap.isTown ? "#4D5A82" : "#8E3526";
    const isWoodBridgeTheme = worldMap.isTown || stage.id === "bamboo" || stage.id === "jade_lotus";
    const accentHex = worldMap.isTown
      ? "#D6AE45"
      : secretTheme?.archAccentColor ?? stage.accentColor;

    // Secondary scenery billboards spread across the massive continent (excluding buildings/platforms/caves!)
    const secKey: SceneryKey = worldMap.isTown
      ? "bamboo"
      : secretTheme?.secondaryScenery ?? STAGE_SECONDARY_SCENERY[stage.id] ?? "pine";
    this.secondaryMat.map = this.sceneryTextures[secKey] ?? this.sceneryTextures.pine;
    this.secondaryMat.color.set(worldMap.isTown ? "#DFEBDF" : secretTheme ? "#FFFFFF" : stage.tintPine);
    this.secondaryMat.needsUpdate = true;

    const activeRadius = worldMap.isTown ? TOWN_RADIUS : ARENA_RADIUS;
    const rimStyle = worldMap.isTown ? 0 : secretTheme?.rimStyle ?? stage.rimStyle;
    let secCount = 0;
    for (let i = 0; i < 220 && secCount < MAX_SECONDARY_SCENERY; i++) {
      const a = i * 2.3999632 + 0.41;
      const r = Math.sqrt((i + 0.5) / 220) * (activeRadius - 18);
      if (r < (worldMap.isTown ? 36 : 32)) continue;
      const landR = getLandRadiusAtAngle(a, rimStyle, activeRadius, worldMap.hasCoastalBay) - 12;
      if (r > landR) continue;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      if (Math.abs(sx) < 16 && Math.abs(sz) < 34) continue;
      if (worldMap.isSceneryBlocked(sx, sz)) continue;
      const size = (worldMap.isTown ? 9.0 : 12.2) + (i % 4) * 2.2;
      this.dummy.position.set(sx, -0.35, sz);
      this.dummy.rotation.set(0, Math.sin(i * 1.9) * 0.16, 0);
      this.dummy.scale.set(i % 2 === 0 ? size : -size, size, 1);
      this.dummy.updateMatrix();
      this.secondaryInst.setMatrixAt(secCount++, this.dummy.matrix);
    }
    this.secondaryInst.count = secCount;
    this.secondaryInst.instanceMatrix.needsUpdate = true;

    // 3D Platforms, Bridges, Piers, Stairs, Buildings, Fortress Walls, Watchtowers, Corridors, Ruins & Caves
    let sIdx = 0;
    let aIdx = 0;
    let rIdx = 0;

    for (const p of worldMap.platforms) {
      const isPier = p.style === "pier";
      const isBridge = p.style === "bridge";
      const trimCol = p.accentColor ?? accentHex;

      if (isPier) {
        // Elevated wooden coastal pier deck (matType 2 = timber planks) + submerged pilings strictly UNDER deck!
        sIdx = this.pushStone(sIdx, p.x, p.height - 0.25, p.z, p.rx * 2, 0.52, p.rz * 2, 0, pierWood, 2);
        const pilingH = p.height + 2.2;
        const pilingCenterY = p.height - 0.50 - pilingH * 0.5;
        for (const ox of [-p.rx + 1.4, 0, p.rx - 1.4]) {
          for (const oz of [-p.rz + 1.4, p.rz - 1.4]) {
            sIdx = this.pushStone(sIdx, p.x + ox, pilingCenterY, p.z + oz, 0.95, pilingH, 0.95, 0, pierDark, 2);
          }
        }
        // Wooden corner/edge railing posts & top gilt rails + warm lamps
        for (const ox of [-p.rx + 1.0, p.rx - 1.0]) {
          for (const oz of [-p.rz + 1.0, 0, p.rz - 1.0]) {
            sIdx = this.pushStone(sIdx, p.x + ox, p.height + 0.48, p.z + oz, 0.48, 0.95, 0.48, 0, pierDark, 2);
          }
        }
        aIdx = this.pushAccent(aIdx, p.x, p.height + 0.88, p.z + p.rz - 0.5, p.rx * 1.94, 0.18, 0.30, 0, trimCol);
        aIdx = this.pushAccent(aIdx, p.x, p.height + 0.88, p.z - p.rz + 0.5, p.rx * 1.94, 0.18, 0.30, 0, trimCol);
        aIdx = this.pushAccent(aIdx, p.x - p.rx + 1.0, p.height + 1.25, p.z + p.rz - 1.0, 0.58, 0.72, 0.58, 0, "#FFD46A");
        aIdx = this.pushAccent(aIdx, p.x + p.rx - 1.0, p.height + 1.25, p.z - p.rz + 1.0, 0.58, 0.72, 0.58, 0, "#FFD46A");
      } else if (isBridge) {
        const horiz = p.rx >= p.rz;
        const deckMat = isWoodBridgeTheme ? 2 : 0;
        const deckCol = isWoodBridgeTheme ? pierWood : stoneBase;
        const railCol = isWoodBridgeTheme ? pierDark : stoneDark;
        // Walkable elevated bridge deck + under-arch stone piers
        sIdx = this.pushStone(sIdx, p.x, p.height - 0.24, p.z, p.rx * 2, 0.48, p.rz * 2, 0, deckCol, deckMat);
        if (horiz) {
          for (const ox of [-p.rx * 0.65, 0, p.rx * 0.65]) {
            sIdx = this.pushStone(sIdx, p.x + ox, p.height * 0.26 - 0.2, p.z, 1.8, p.height + 0.4, p.rz * 1.7, 0, stoneDark, 0);
          }
          // Balustrade curbs along north & south bridge edges + 4 corner lantern pillars
          sIdx = this.pushStone(sIdx, p.x, p.height + 0.42, p.z - p.rz + 0.4, p.rx * 1.96, 0.84, 0.65, 0, railCol, deckMat);
          sIdx = this.pushStone(sIdx, p.x, p.height + 0.42, p.z + p.rz - 0.4, p.rx * 1.96, 0.84, 0.65, 0, railCol, deckMat);
          aIdx = this.pushAccent(aIdx, p.x, p.height + 0.86, p.z - p.rz + 0.4, p.rx * 1.98, 0.14, 0.72, 0, trimCol);
          aIdx = this.pushAccent(aIdx, p.x, p.height + 0.86, p.z + p.rz - 0.4, p.rx * 1.98, 0.14, 0.72, 0, trimCol);
          for (const ox of [-p.rx + 0.7, p.rx - 0.7]) {
            for (const oz of [-p.rz + 0.7, p.rz - 0.7]) {
              sIdx = this.pushStone(sIdx, p.x + ox, p.height + 1.05, p.z + oz, 0.85, 2.1, 0.85, 0, railCol, 0);
              aIdx = this.pushAccent(aIdx, p.x + ox, p.height + 2.35, p.z + oz, 0.68, 0.78, 0.68, 0, "#FFD46A");
            }
          }
        } else {
          for (const oz of [-p.rz * 0.65, 0, p.rz * 0.65]) {
            sIdx = this.pushStone(sIdx, p.x, p.height * 0.26 - 0.2, p.z + oz, p.rx * 1.7, p.height + 0.4, 1.8, 0, stoneDark, 0);
          }
          // Balustrade curbs along west & east bridge edges + 4 corner lantern pillars
          sIdx = this.pushStone(sIdx, p.x - p.rx + 0.4, p.height + 0.42, p.z, 0.65, 0.84, p.rz * 1.96, 0, railCol, deckMat);
          sIdx = this.pushStone(sIdx, p.x + p.rx - 0.4, p.height + 0.42, p.z, 0.65, 0.84, p.rz * 1.96, 0, railCol, deckMat);
          aIdx = this.pushAccent(aIdx, p.x - p.rx + 0.4, p.height + 0.86, p.z, 0.72, 0.14, p.rz * 1.98, 0, trimCol);
          aIdx = this.pushAccent(aIdx, p.x + p.rx - 0.4, p.height + 0.86, p.z, 0.72, 0.14, p.rz * 1.98, 0, trimCol);
          for (const ox of [-p.rx + 0.7, p.rx - 0.7]) {
            for (const oz of [-p.rz + 0.7, p.rz - 0.7]) {
              sIdx = this.pushStone(sIdx, p.x + ox, p.height + 1.05, p.z + oz, 0.85, 2.1, 0.85, 0, railCol, 0);
              aIdx = this.pushAccent(aIdx, p.x + ox, p.height + 2.35, p.z + oz, 0.68, 0.78, 0.68, 0, "#FFD46A");
            }
          }
        }
      } else {
        const deckMat = p.style === "cliff_terrace" ? 1 : 0;
        const deckCol = stoneBase;
        sIdx = this.pushStone(sIdx, p.x, p.height * 0.5 - 0.08, p.z, p.rx * 2, p.height + 0.16, p.rz * 2, 0, deckCol, deckMat);
        aIdx = this.pushAccent(aIdx, p.x, p.height - 0.05, p.z + p.rz - 0.2, p.rx * 2.02, 0.16, 0.4, 0, trimCol);
        aIdx = this.pushAccent(aIdx, p.x, p.height - 0.05, p.z - p.rz + 0.2, p.rx * 2.02, 0.16, 0.4, 0, trimCol);
        const dir = p.rampDir ?? "south";
        const steps = 4;
        if (dir === "south") {
          const stairW = Math.min(p.rx * 1.35, 16.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sz = p.z + p.rz + frac * p.rampLen;
            sIdx = this.pushStone(sIdx, p.x, sh * 0.5 - 0.04, sz, stairW, sh + 0.08, p.rampLen / steps + 0.2, 0, stoneDark, 0);
          }
        } else if (dir === "north") {
          const stairW = Math.min(p.rx * 1.35, 16.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sz = p.z - p.rz - frac * p.rampLen;
            sIdx = this.pushStone(sIdx, p.x, sh * 0.5 - 0.04, sz, stairW, sh + 0.08, p.rampLen / steps + 0.2, 0, stoneDark, 0);
          }
        } else if (dir === "east") {
          const stairW = Math.min(p.rz * 1.35, 15.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sx = p.x + p.rx + frac * p.rampLen;
            sIdx = this.pushStone(sIdx, sx, sh * 0.5 - 0.04, p.z, p.rampLen / steps + 0.2, sh + 0.08, stairW, 0, stoneDark, 0);
          }
        } else if (dir === "west") {
          const stairW = Math.min(p.rz * 1.35, 15.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sx = p.x - p.rx - frac * p.rampLen;
            sIdx = this.pushStone(sIdx, sx, sh * 0.5 - 0.04, p.z, p.rampLen / steps + 0.2, sh + 0.08, stairW, 0, stoneDark, 0);
          }
        }
      }
    }

    for (const ob of worldMap.obstacles) {
      const baseH = ob.kind === "boat" ? -1.18 : worldMap.getTerrainHeight(ob.x, ob.z);
      const col = ob.color ?? stoneBase;
      const roofCol = ob.roofColor ?? defaultRoof;

      if (ob.kind === "palace") {
        const w = ob.width ?? 22;
        const d = ob.depth ?? 13;
        const h = ob.height;
        // Double stone plinth
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.75, ob.z, w + 3.6, 1.5, d + 3.2, 0, stoneDark, 0);
        // Main hall body + recessed upper story
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.5 + h * 0.34, ob.z, w * 0.86, h * 0.68, d * 0.82, 0, col, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.5 + h * 0.76, ob.z, w * 0.66, h * 0.28, d * 0.62, 0, col, 0);
        // 4 Front vermilion colonnade pillars
        for (const pxOff of [-0.36, -0.14, 0.14, 0.36]) {
          sIdx = this.pushStone(sIdx, ob.x + w * pxOff, baseH + 1.5 + h * 0.28, ob.z + d * 0.48, 0.75, h * 0.56, 0.75, 0, vermilion, 2);
        }
        // Framed dark doorway + warm glowing lattice window strips
        sIdx = this.pushStone(sIdx, ob.x, baseH + 3.1, ob.z + d * 0.42, Math.min(5.2, w * 0.26), 3.6, 0.42, 0, "#3A241A", 2);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 3.05, ob.z + d * 0.45, Math.min(4.2, w * 0.20), 3.0, 0.36, 0, "#F5B84E");
        aIdx = this.pushAccent(aIdx, ob.x - w * 0.28, baseH + 3.4, ob.z + d * 0.43, 2.2, 1.7, 0.36, 0, "#FFD476");
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.28, baseH + 3.4, ob.z + d * 0.43, 2.2, 1.7, 0.36, 0, "#FFD476");
        // Double-eave curved pitched Song-Yuan palace roofs
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 1.5 + h * 0.54, ob.z, w * 1.24, h * 0.38, d * 1.32, 0, roofCol);
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 1.5 + h * 0.86, ob.z, w * 0.96, h * 0.44, d * 1.02, 0, roofCol);
        // Golden rooftop ridge beam (正脊) + twin upturned ridge finials (吻兽)
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 1.5 + h * 1.28, ob.z, w * 0.34, 0.55, 0.72, 0, "#E5BD52");
        aIdx = this.pushAccent(aIdx, ob.x - w * 0.17, baseH + 1.5 + h * 1.32, ob.z, 0.75, 1.25, 0.75, 0, "#F2CC5C");
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.17, baseH + 1.5 + h * 1.32, ob.z, 0.75, 1.25, 0.75, 0, "#F2CC5C");
      } else if (ob.kind === "pagoda") {
        // 4 tapering curved-eaves pagoda tiers with glowing windows & eaves lanterns
        const tiers = 4;
        const baseW = ob.radius * 1.9;
        let curY = baseH;
        sIdx = this.pushStone(sIdx, ob.x, curY + 0.7, ob.z, baseW + 2.2, 1.4, baseW + 2.2, 0, stoneDark, 0);
        curY += 1.4;
        const tierH = (ob.height - 3.6) / tiers;
        for (let t = 0; t < tiers; t++) {
          const shrink = 1 - t * 0.17;
          const tw = baseW * shrink;
          sIdx = this.pushStone(sIdx, ob.x, curY + tierH * 0.46, ob.z, tw, tierH * 0.92, tw, 0, col, 0);
          aIdx = this.pushAccent(aIdx, ob.x, curY + tierH * 0.42, ob.z + tw * 0.52, tw * 0.28, tierH * 0.36, 0.35, 0, "#F2BA54");
          rIdx = this.pushRoof(rIdx, ob.x, curY + tierH * 0.76, ob.z, tw * 1.66, tierH * 0.62, tw * 1.66, 0, roofCol);
          if (t < 3) {
            aIdx = this.pushAccent(aIdx, ob.x - tw * 0.72, curY + tierH * 0.72, ob.z + tw * 0.72, 0.38, 0.52, 0.38, 0, "#FFD86B");
            aIdx = this.pushAccent(aIdx, ob.x + tw * 0.72, curY + tierH * 0.72, ob.z + tw * 0.72, 0.38, 0.52, 0.38, 0, "#FFD86B");
          }
          curY += tierH;
        }
        // Tall golden pagoda spire finial
        aIdx = this.pushAccent(aIdx, ob.x, curY + 1.8, ob.z, 0.92, 3.6, 0.92, 0, "#F2CC5C");
      } else if (ob.kind === "pavilion") {
        const r = ob.radius * 0.85;
        const h = ob.height;
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.45, ob.z, r * 2.3, 0.9, r * 2.3, 0, stoneDark, 0);
        // Wooden waist railings around open pavilion sides
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.25, ob.z - r * 0.8, r * 1.6, 0.65, 0.36, 0, vermilion, 2);
        sIdx = this.pushStone(sIdx, ob.x - r * 0.8, baseH + 1.25, ob.z, 0.36, 0.65, r * 1.6, 0, vermilion, 2);
        sIdx = this.pushStone(sIdx, ob.x + r * 0.8, baseH + 1.25, ob.z, 0.36, 0.65, r * 1.6, 0, vermilion, 2);
        for (const sx of [-r * 0.8, r * 0.8]) {
          for (const sz of [-r * 0.8, r * 0.8]) {
            sIdx = this.pushStone(sIdx, ob.x + sx, baseH + 0.9 + h * 0.36, ob.z + sz, 0.68, h * 0.72, 0.68, 0, vermilion, 2);
          }
        }
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 0.9 + h * 0.64, ob.z, r * 3.15, h * 0.56, r * 3.15, 0, roofCol);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.9 + h * 0.54, ob.z, 0.85, 0.95, 0.85, 0, "#FFD670");
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.9 + h * 1.22, ob.z, 0.7, 0.95, 0.7, 0, "#E5BD52");
      } else if (ob.kind === "house") {
        const w = ob.width ?? 10;
        const d = ob.depth ?? 7.8;
        const h = ob.height;
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.35, ob.z, w + 1.1, 0.7, d + 1.1, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.7 + h * 0.42, ob.z, w * 0.92, h * 0.84, d * 0.88, 0, col, 0);
        // Framed wooden door & flanking lattice windows
        sIdx = this.pushStone(sIdx, ob.x, baseH + 2.0, ob.z + d * 0.45, 2.2, 2.3, 0.38, 0, "#3A241A", 2);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 1.98, ob.z + d * 0.47, 1.55, 1.85, 0.34, 0, "#F0B654");
        aIdx = this.pushAccent(aIdx, ob.x - w * 0.27, baseH + 2.35, ob.z + d * 0.46, 1.35, 1.15, 0.32, 0, "#FFE088");
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.27, baseH + 2.35, ob.z + d * 0.46, 1.35, 1.15, 0.32, 0, "#FFE088");
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 0.7 + h * 0.74, ob.z, w * 1.28, h * 0.58, d * 1.34, 0, roofCol);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.7 + h * 1.30, ob.z, w * 0.32, 0.36, 0.45, 0, "#D9B864");
      } else if (ob.kind === "corridor") {
        // Covered Song-Yuan Gallery Corridor (飞檐游廊)
        const w = ob.width ?? 5.5;
        const d = ob.depth ?? 22;
        const h = ob.height;
        const alongZ = d >= w;
        const len = alongZ ? d : w;
        const span = alongZ ? w : d;
        // Stone plinth curb + warm timber floor walkway
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.32, ob.z, w + 0.8, 0.64, d + 0.8, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.66, ob.z, w * 0.96, 0.24, d * 0.96, 0, pierWood, 2);
        const colCount = Math.max(3, Math.floor(len / 5.5));
        for (let i = 0; i < colCount; i++) {
          const offset = -len * 0.44 + (i / (colCount - 1)) * len * 0.88;
          for (const side of [-1, 1]) {
            const cx = alongZ ? ob.x + side * (span * 0.40) : ob.x + offset;
            const cz = alongZ ? ob.z + offset : ob.z + side * (span * 0.40);
            sIdx = this.pushStone(sIdx, cx, baseH + 0.78 + h * 0.34, cz, 0.54, h * 0.68, 0.54, 0, vermilion, 2);
            if (i % 2 === 1 && side === 1) {
              aIdx = this.pushAccent(aIdx, cx, baseH + 0.78 + h * 0.56, cz, 0.48, 0.66, 0.48, 0, "#FFD46A");
            }
          }
        }
        // Top wooden tie-beam & continuous curved eaves roof
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.78 + h * 0.68, ob.z, w * 0.92, 0.65, d * 0.92, 0, vermilion, 2);
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 0.78 + h * 0.71, ob.z, w * 1.48, h * 0.44, d * 1.18, 0, roofCol);
        aIdx = this.pushAccent(
          aIdx,
          ob.x,
          baseH + 0.78 + h * 1.12,
          ob.z,
          alongZ ? 0.48 : len * 0.38,
          0.32,
          alongZ ? len * 0.38 : 0.48,
          0,
          "#E5BD52"
        );
      } else if (ob.kind === "fortress_wall") {
        // Thick Battered Stone Rampart Wall with Crenellated Battlements (城垛) & Braziers
        const w = ob.width ?? 36;
        const d = ob.depth ?? 5.5;
        const h = ob.height;
        const alongX = w >= d;
        const len = alongX ? w : d;
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.44, ob.z, w, h * 0.88, d, 0, col, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.90, ob.z, w + 0.8, 0.75, d + 0.8, 0, stoneDark, 0);
        const merlons = Math.max(4, Math.floor(len / 4.2));
        for (let i = 0; i < merlons; i++) {
          const offset = -len * 0.44 + (i / (merlons - 1)) * len * 0.88;
          const mx = alongX ? ob.x + offset : ob.x;
          const mz = alongX ? ob.z : ob.z + offset;
          sIdx = this.pushStone(sIdx, mx, baseH + h + 0.55, mz, alongX ? 2.1 : d * 0.82, 1.35, alongX ? d * 0.82 : 2.1, 0, stoneDark, 0);
          if (i % 3 === 1) {
            aIdx = this.pushAccent(aIdx, mx, baseH + h + 1.45, mz, 0.78, 0.78, 0.78, 0, roofCol);
          }
        }
      } else if (ob.kind === "watchtower") {
        // Fortified Bastion Watchtower (角楼/箭楼) with Double Curved Eaves & Beacon Flame
        const r = ob.radius * 1.1;
        const h = ob.height;
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.24, ob.z, r * 2.1, h * 0.48, r * 2.1, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.62, ob.z, r * 1.55, h * 0.34, r * 1.55, 0, col, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + h * 0.62, ob.z + r * 0.80, 1.1, 1.65, 0.35, 0, "#FF8F3E");
        aIdx = this.pushAccent(aIdx, ob.x - r * 0.46, baseH + h * 0.62, ob.z + r * 0.80, 0.65, 1.25, 0.35, 0, "#FFD46A");
        aIdx = this.pushAccent(aIdx, ob.x + r * 0.46, baseH + h * 0.62, ob.z + r * 0.80, 0.65, 1.25, 0.35, 0, "#FFD46A");
        rIdx = this.pushRoof(rIdx, ob.x, baseH + h * 0.48, ob.z, r * 2.65, h * 0.22, r * 2.65, 0, roofCol);
        rIdx = this.pushRoof(rIdx, ob.x, baseH + h * 0.78, ob.z, r * 2.15, h * 0.30, r * 2.15, 0, roofCol);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + h * 1.10, ob.z, 1.05, 1.65, 1.05, 0, "#FFCE5C");
      } else if (ob.kind === "ruin") {
        // Shattered Ancient Ruin Complex (断壁残垣遗迹) with broken pillars & glowing rune stele
        const w = ob.width ?? 12;
        const d = ob.depth ?? 8;
        const h = ob.height;
        const rot = ob.rotY ?? 0;
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.42, ob.z, w, 0.85, d, rot, stoneDark, 1);
        sIdx = this.pushStone(sIdx, ob.x - w * 0.30, baseH + h * 0.44, ob.z - d * 0.22, w * 0.42, h * 0.88, 1.65, rot + 0.08, col, 1);
        sIdx = this.pushStone(sIdx, ob.x + w * 0.28, baseH + h * 0.28, ob.z + d * 0.16, w * 0.32, h * 0.56, 1.55, rot - 0.12, stoneDark, 1);
        sIdx = this.pushStone(sIdx, ob.x - w * 0.05, baseH + h * 0.34, ob.z + d * 0.28, 1.4, h * 0.68, 1.4, rot, stoneBase, 1);
        sIdx = this.pushStone(sIdx, ob.x + w * 0.16, baseH + 0.95, ob.z - d * 0.18, 4.4, 1.15, 1.55, rot + 0.42, col, 1);
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.08, baseH + 2.2, ob.z, 0.85, 2.8, 0.28, rot, roofCol);
      } else if (ob.kind === "cliff") {
        // Song-Yuan axe-cut ink rock cliffs (matType = 1, zero masonry grid!)
        const w = ob.width ?? ob.radius * 1.9;
        const d = ob.depth ?? ob.radius * 1.4;
        const h = ob.height;
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.34, ob.z, w, h * 0.68, d, 0.14, col, 1);
        sIdx = this.pushStone(sIdx, ob.x - w * 0.22, baseH + h * 0.52, ob.z - d * 0.12, w * 0.62, h * 0.64, d * 0.76, -0.22, stoneDark, 1);
        sIdx = this.pushStone(sIdx, ob.x + w * 0.24, baseH + h * 0.46, ob.z + d * 0.08, w * 0.52, h * 0.56, d * 0.68, 0.30, col, 1);
        // Steep craggy ink-wash mountain spire caps
        rIdx = this.pushRoof(rIdx, ob.x, baseH + h * 0.60, ob.z - d * 0.05, w * 0.92, h * 0.84, d * 0.86, 0.25, roofCol);
        rIdx = this.pushRoof(rIdx, ob.x + w * 0.18, baseH + h * 0.46, ob.z + d * 0.1, w * 0.56, h * 0.66, d * 0.56, -0.4, stoneDark);
      } else if (ob.kind === "lighthouse") {
        const h = ob.height;
        const r = ob.radius * 1.4;
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.1, ob.z, r * 1.65, 2.2, r * 1.65, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 2.2 + h * 0.38, ob.z, r * 1.05, h * 0.76, r * 1.05, 0, col, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 2.2 + h * 0.74, ob.z, r * 1.54, 0.95, r * 1.54, 0, stoneDark, 0);
        // Radiant coastal beacon lantern core
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 2.2 + h * 0.85, ob.z, r * 0.88, 3.8, r * 0.88, 0, "#FFD86B");
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 2.2 + h * 0.94, ob.z, r * 1.92, 5.2, r * 1.92, 0, roofCol);
      } else if (ob.kind === "stele") {
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.45, ob.z, 2.2, 0.9, 1.5, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.9 + ob.height * 0.45, ob.z, 1.45, ob.height * 0.9, 0.65, 0, stoneBase, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.9 + ob.height * 0.55, ob.z + 0.36, 0.75, ob.height * 0.52, 0.14, 0, col);
      } else if (ob.kind === "boat") {
        const rot = ob.rotY ?? 0;
        const bw = ob.width ?? 12;
        const bd = ob.depth ?? 4.5;
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.55, ob.z, bw, 1.1, bd, rot, col, 2);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 2.0, ob.z, bw * 0.52, 1.8, bd * 0.78, rot, "#D9CEB8", 2);
        rIdx = this.pushRoof(rIdx, ob.x, baseH + 2.82, ob.z, bw * 0.68, 1.95, bd * 1.05, rot, roofCol);
        aIdx = this.pushAccent(
          aIdx,
          ob.x + Math.cos(rot) * bw * 0.44,
          baseH + 1.85,
          ob.z - Math.sin(rot) * bw * 0.44,
          0.72,
          0.95,
          0.72,
          rot,
          "#FFD46A"
        );
      } else if (ob.kind === "wall" && ob.width && ob.depth) {
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.5, ob.z, ob.width, ob.height, ob.depth, 0, stoneDark, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + ob.height + 0.25, ob.z, ob.width + 0.5, 0.45, ob.depth + 0.5, 0, col);
      } else if (ob.kind === "forge") {
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.3, ob.z, 3.8, 2.6, 3.4, 0, "#504642", 1);
        aIdx = this.pushAccent(aIdx, ob.x + 1.4, baseH + 1.4, ob.z, 1.4, 1.2, 1.6, 0, "#FF6E26");
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 2.8, ob.z, 4.4, 0.42, 4.0, 0, "#C86428");
      } else if (ob.kind === "crag") {
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.42, ob.z, ob.radius * 1.65, ob.height * 0.84, ob.radius * 1.5, 0.35, stoneDark, 1);
        rIdx = this.pushRoof(rIdx, ob.x + 0.4, baseH + ob.height * 0.62, ob.z - 0.2, ob.radius * 1.48, ob.height * 0.76, ob.radius * 1.38, -0.45, col);
      } else {
        // Pillar / Arch Post / Pavilion Post
        const w = ob.kind === "arch_post" ? 1.85 : 1.45;
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.5, ob.z, w, ob.height, w, 0, stoneBase, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.45, ob.z, w + 0.65, 0.9, w + 0.65, 0, stoneDark, 0);
        if (ob.hasArch && ob.archSpan) {
          const rot = ob.archRotY ?? 0;
          const cx = ob.x + Math.cos(rot) * (ob.archSpan * 0.5);
          const cz = ob.z + Math.sin(rot) * (ob.archSpan * 0.5);
          sIdx = this.pushStone(sIdx, cx, baseH + ob.height - 0.5, cz, ob.archSpan + 3.2, 1.15, 1.95, rot, stoneDark, 0);
          aIdx = this.pushAccent(aIdx, cx, baseH + ob.height + 0.36, cz, ob.archSpan + 4.8, 0.52, 2.5, rot, col);
          rIdx = this.pushRoof(rIdx, cx, baseH + ob.height + 0.58, cz, ob.archSpan + 6.8, 2.65, 4.6, rot, roofCol);
        }
        if (ob.hasLantern) {
          aIdx = this.pushAccent(aIdx, ob.x, baseH + ob.height * 0.72, ob.z + 1.15, 0.72, 0.96, 0.72, 0, "#FFD464");
        }
      }
    }

    // Build organic axe-cut jagged rocky cave archways around each interactive MapCave (matType = 1!)
    let cIdx = 0;
    for (const cave of worldMap.caves) {
      if (cIdx >= MAX_CAVES) break;
      const rot = cave.facingAngle;
      const fx = Math.sin(rot);
      const fz = Math.cos(rot);
      const rx = Math.cos(rot);
      const rz = -Math.sin(rot);
      // Backing jagged mountain cliff & stepped crag archway boulders (zero square tile grid!)
      sIdx = this.pushStone(sIdx, cave.x - fx * 4.2, cave.y + 5.2, cave.z - fz * 4.2, 14.2, 11.4, 5.8, rot + 0.08, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x - rx * 4.6 - fx * 0.8, cave.y + 3.9, cave.z - rz * 4.6 - fz * 0.8, 4.4, 8.2, 5.0, rot - 0.14, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x + rx * 4.6 - fx * 0.8, cave.y + 3.9, cave.z + rz * 4.6 - fz * 0.8, 4.4, 8.2, 5.0, rot + 0.16, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x - rx * 2.4 - fx * 0.6, cave.y + 7.2, cave.z - rz * 2.4 - fz * 0.6, 5.6, 3.2, 4.8, rot - 0.18, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x + rx * 2.4 - fx * 0.6, cave.y + 7.2, cave.z + rz * 2.4 - fz * 0.6, 5.6, 3.2, 4.8, rot + 0.22, stoneDark, 1);
      // Mossy rocky spire crags crowning the grotto entrance
      rIdx = this.pushRoof(rIdx, cave.x - fx * 2.8, cave.y + 8.2, cave.z - fz * 2.8, 15.0, 10.6, 9.4, rot + 0.18, "#4A524F");
      rIdx = this.pushRoof(rIdx, cave.x - rx * 5.2 - fx * 1.4, cave.y + 5.8, cave.z - rz * 5.2 - fz * 1.4, 7.6, 7.2, 6.8, rot - 0.35, stoneDark);
      rIdx = this.pushRoof(rIdx, cave.x + rx * 5.2 - fx * 1.4, cave.y + 5.4, cave.z + rz * 5.2 - fz * 1.4, 7.2, 6.8, 6.4, rot + 0.42, stoneDark);
      aIdx = this.pushAccent(aIdx, cave.x - rx * 3.6 + fx * 1.4, cave.y + 2.4, cave.z - rz * 3.6 + fz * 1.4, 0.85, 1.15, 0.85, rot, cave.color);
      aIdx = this.pushAccent(aIdx, cave.x + rx * 3.6 + fx * 1.4, cave.y + 2.4, cave.z + rz * 3.6 + fz * 1.4, 0.85, 1.15, 0.85, rot, cave.color);

      // Portal energy plane inside the arch mouth
      this.dummy.position.set(cave.x + fx * 0.45, cave.y + 0.02, cave.z + fz * 0.45);
      this.dummy.rotation.set(0, rot, 0);
      this.dummy.scale.set(6.2, 6.6, 1);
      this.dummy.updateMatrix();
      this.cavePortalInst.setMatrixAt(cIdx, this.dummy.matrix);
      this.tmpCol.set(cave.color);
      this.caveColors[cIdx * 3] = this.tmpCol.r;
      this.caveColors[cIdx * 3 + 1] = this.tmpCol.g;
      this.caveColors[cIdx * 3 + 2] = this.tmpCol.b;
      this.caveExplored[cIdx] = cave.explored ? 1 : 0;
      cIdx += 1;
    }
    this.cavePortalInst.visible = cIdx > 0;
    if (cIdx > 0) {
      this.cavePortalInst.count = cIdx;
      this.cavePortalInst.instanceMatrix.needsUpdate = true;
      this.caveColorAttr.needsUpdate = true;
      this.caveExploredAttr.needsUpdate = true;
    }

    // Animated Cliffside Waterfalls
    let wIdx = 0;
    for (const wf of worldMap.waterfalls) {
      if (wIdx >= MAX_WATERFALLS) break;
      this.dummy.position.set(wf.x, wf.y, wf.z);
      this.dummy.rotation.set(0, wf.rotY, 0);
      this.dummy.scale.set(wf.width, wf.height, 1);
      this.dummy.updateMatrix();
      this.waterfallInst.setMatrixAt(wIdx++, this.dummy.matrix);
      this.waterfallMat.uniforms.uWaterColor.value.set(wf.color);
    }
    this.waterfallInst.visible = wIdx > 0;
    if (wIdx > 0) {
      this.waterfallInst.count = wIdx;
      this.waterfallInst.instanceMatrix.needsUpdate = true;
    }

    // North Boss Summon Bell Altar in campaigns
    if (worldMap.bossAltarPos) {
      const { x, z } = worldMap.bossAltarPos;
      const by = worldMap.getTerrainHeight(x, z);
      sIdx = this.pushStone(sIdx, x - 3.2, by + 3.4, z, 0.95, 6.8, 0.95, 0, stoneDark, 0);
      sIdx = this.pushStone(sIdx, x + 3.2, by + 3.4, z, 0.95, 6.8, 0.95, 0, stoneDark, 0);
      sIdx = this.pushStone(sIdx, x, by + 6.9, z, 8.2, 0.95, 1.25, 0, stoneDark, 0);
      rIdx = this.pushRoof(rIdx, x, by + 7.2, z, 10.2, 2.75, 4.0, 0, defaultRoof);
      aIdx = this.pushAccent(aIdx, x, by + 3.8, z, 2.5, 3.2, 2.5, 0, "#E5B94C");
    }

    this.archStoneInst.count = sIdx;
    this.archStoneInst.instanceMatrix.needsUpdate = true;
    this.archStoneColorAttr.needsUpdate = true;
    this.archStoneMatTypeAttr.needsUpdate = true;

    this.archAccentInst.count = aIdx;
    this.archAccentInst.instanceMatrix.needsUpdate = true;
    this.archAccentColorAttr.needsUpdate = true;

    this.archRoofInst.count = rIdx;
    this.archRoofInst.instanceMatrix.needsUpdate = true;
    this.archRoofColorAttr.needsUpdate = true;

    // Update NPC base heights inside town
    if (worldMap.isTown) {
      for (const entry of this.npcMeshes) {
        const def = TOWN_NPCS.find((n) => n.id === entry.id);
        if (def) {
          entry.baseY = worldMap.getTerrainHeight(def.x, def.z);
          entry.group.position.set(def.x, entry.baseY, def.z);
        }
      }
    }
  }

  update(
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    worldMap: WorldMapSystem,
    camera: THREE.PerspectiveCamera
  ): void {
    this.archStoneMat.uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
    this.archAccentMat.uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
    this.archAccentMat.uniforms.uTime.value = elapsed;
    this.archRoofMat.uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
    this.waterfallMat.uniforms.uTime.value = elapsed;
    this.cavePortalMat.uniforms.uTime.value = elapsed;

    // Update explored glow state on cave portals live
    if (worldMap.caves.length > 0) {
      let dirty = false;
      for (let i = 0; i < worldMap.caves.length && i < MAX_CAVES; i++) {
        const v = worldMap.caves[i].explored ? 1 : 0;
        if (this.caveExplored[i] !== v) {
          this.caveExplored[i] = v;
          dirty = true;
        }
      }
      if (dirty) this.caveExploredAttr.needsUpdate = true;
    }

    if (worldMap.isTown) {
      this.portalMat.uniforms.uTime.value = elapsed;
      this.portalDisc.rotation.y = elapsed * 0.25;
      for (let i = 0; i < this.npcMeshes.length; i++) {
        const n = this.npcMeshes[i];
        n.sprite.quaternion.copy(camera.quaternion);
        n.sprite.position.y = Math.sin(elapsed * 2.2 + i * 1.4) * 0.08;
        const pulse = 0.94 + 0.08 * Math.sin(elapsed * 3.1 + i);
        n.ring.scale.set(pulse, pulse, 1);
      }
    }

    // Chests
    let cCount = 0;
    for (let i = 0; i < worldMap.chests.length && cCount < MAX_CHESTS; i++) {
      const c = worldMap.chests[i];
      this.dummy.position.set(c.x, c.y + (c.opened ? 0.0 : Math.sin(elapsed * 3.0 + i) * 0.06), c.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, c.opened ? 0.42 : 1.0, 1);
      this.dummy.updateMatrix();
      this.chestInst.setMatrixAt(cCount, this.dummy.matrix);
      this.chestColors.set(c.opened ? "#5A554E" : c.color);
      this.chestInst.setColorAt(cCount, this.chestColors);
      cCount += 1;
    }
    this.chestInst.visible = cCount > 0;
    if (cCount > 0) {
      this.chestInst.count = cCount;
      this.chestInst.instanceMatrix.needsUpdate = true;
      if (this.chestInst.instanceColor) this.chestInst.instanceColor.needsUpdate = true;
    }

    // Breakable Props
    let bCount = 0;
    for (let i = 0; i < worldMap.breakables.length && bCount < MAX_BREAKABLES; i++) {
      const b = worldMap.breakables[i];
      if (b.broken) continue;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, i * 0.85, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.breakableInst.setMatrixAt(bCount, this.dummy.matrix);
      this.chestColors.set(b.color);
      this.breakableInst.setColorAt(bCount, this.chestColors);
      bCount += 1;
    }
    this.breakableInst.visible = bCount > 0;
    if (bCount > 0) {
      this.breakableInst.count = bCount;
      this.breakableInst.instanceMatrix.needsUpdate = true;
      if (this.breakableInst.instanceColor) this.breakableInst.instanceColor.needsUpdate = true;
    }
  }
}
